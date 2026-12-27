use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use tokio::sync::Mutex;
use tokio_util::sync::CancellationToken;

#[derive(Default)]
pub struct DownloadManagerState {
    /// The current run of each task. A run stays here after it is stopped and
    /// until it has wound down, unless a newer run of the task replaces it.
    pub runs: HashMap<String, DownloadRun>,
}

impl DownloadManagerState {
    /// Registers a new run of `task_id`, stopping the run it replaces.
    pub fn start_run(&mut self, task_id: &str) -> DownloadRun {
        let run = DownloadRun::default();
        if let Some(previous) = self.runs.insert(task_id.to_string(), run.clone()) {
            log::info!("Cancelling existing download task: {task_id}");
            previous.stop(StopReason::Replaced);
        }
        run
    }

    /// Pauses the running run of `task_id`. False when there is none.
    pub fn pause(&mut self, task_id: &str) -> bool {
        match self.runs.get(task_id) {
            Some(run) if !run.token.is_cancelled() => {
                run.stop(StopReason::Paused);
                true
            }
            _ => false,
        }
    }

    /// Cancels the current run of `task_id`, including a paused one that is
    /// still winding down, so its partial files are discarded rather than
    /// kept for a resume. False when there is none.
    pub fn cancel(&mut self, task_id: &str) -> bool {
        match self.runs.get(task_id) {
            Some(run) => {
                run.stop(StopReason::Cancelled);
                true
            }
            None => false,
        }
    }

    /// Takes a run that has ended out of the manager and says whether its
    /// files must be deleted: only when the user cancelled it. A paused run
    /// keeps its partial .tmp/.url so it can be resumed, and a replaced run
    /// leaves the files to the run that replaced it.
    ///
    /// The decision reads only this run's own stop reason, and the entry is
    /// removed only if it is still this run, so it does not matter in what
    /// order an old run winding down and a newer run of the task stop or end.
    pub fn finish_run(&mut self, task_id: &str, run: &DownloadRun) -> bool {
        if self
            .runs
            .get(task_id)
            .is_some_and(|current| current.is_same_run(run))
        {
            self.runs.remove(task_id);
        }
        run.stop_reason() == Some(StopReason::Cancelled)
    }
}

/// Why a run was stopped. Whoever stops a run records the reason on that run,
/// so it never has to be worked out later from state shared by task id.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum StopReason {
    /// The user cancelled: the run discards its partial and final files.
    Cancelled,
    /// The user paused: the run keeps its partial .tmp/.url for a resume.
    Paused,
    /// A newer run of the same task took over: the files are now that run's,
    /// so this one leaves them alone.
    Replaced,
}

/// One `download_files` call for a task: its cancel token and the reason it
/// was stopped, if it was.
#[derive(Clone, Default)]
pub struct DownloadRun {
    pub token: CancellationToken,
    stop_reason: Arc<std::sync::Mutex<Option<StopReason>>>,
}

impl DownloadRun {
    /// Records `reason` and cancels the run. A cancel overrides a pause
    /// (cancelling a paused task that is still winding down), and a
    /// replacement overrides both, since the files now belong to the new run.
    pub fn stop(&self, reason: StopReason) {
        {
            let mut current = self.stop_reason.lock().unwrap_or_else(|e| e.into_inner());
            let overrides = matches!(
                (*current, reason),
                (None, _)
                    | (_, StopReason::Replaced)
                    | (Some(StopReason::Paused), StopReason::Cancelled)
            );
            if overrides {
                *current = Some(reason);
            }
        }
        self.token.cancel();
    }

    pub fn stop_reason(&self) -> Option<StopReason> {
        *self.stop_reason.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// Whether `other` is this same run rather than another run of the task.
    pub fn is_same_run(&self, other: &DownloadRun) -> bool {
        Arc::ptr_eq(&self.stop_reason, &other.stop_reason)
    }
}

#[derive(serde::Deserialize, Clone, Debug)]
pub struct ProxyConfig {
    pub url: String,
    pub username: Option<String>,
    pub password: Option<String>,
    pub no_proxy: Option<Vec<String>>, // List of domains to bypass proxy
    pub ignore_ssl: Option<bool>,      // Ignore SSL certificate verification
}

#[derive(serde::Deserialize, Clone, Debug)]
pub struct DownloadItem {
    pub url: String,
    pub save_path: String,
    pub proxy: Option<ProxyConfig>,
    pub sha256: Option<String>,
    pub size: Option<u64>,
    pub model_id: Option<String>,
}

#[derive(serde::Serialize, Clone, Debug)]
pub struct DownloadEvent {
    pub transferred: u64,
    pub total: u64,
}

/// Structure to track progress for each file in parallel downloads
#[derive(Clone)]
pub struct ProgressTracker {
    file_progress: Arc<Mutex<HashMap<String, u64>>>,
    total_size: Arc<AtomicU64>,
}

impl ProgressTracker {
    pub fn new(_items: &[DownloadItem], sizes: HashMap<String, u64>) -> Self {
        let total_size: u64 = sizes.values().sum();
        ProgressTracker {
            file_progress: Arc::new(Mutex::new(HashMap::new())),
            total_size: Arc::new(AtomicU64::new(total_size)),
        }
    }

    pub async fn update_progress(&self, file_id: &str, transferred: u64) {
        let mut progress = self.file_progress.lock().await;
        progress.insert(file_id.to_string(), transferred);
    }

    /// Add `additional` bytes to the running total. Used when the true size is
    /// only known after the GET response (HEAD may have reported 0 or been
    /// blocked).
    pub fn add_to_total(&self, additional: u64) {
        self.total_size.fetch_add(additional, Ordering::Relaxed);
    }

    pub async fn get_total_progress(&self) -> (u64, u64) {
        let progress = self.file_progress.lock().await;
        let total_transferred: u64 = progress.values().sum();
        (total_transferred, self.total_size.load(Ordering::Relaxed))
    }
}
