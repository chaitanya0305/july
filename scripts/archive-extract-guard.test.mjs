import assert from 'node:assert/strict'
import test from 'node:test'
import {
  assertSafeArchivePath,
  assertSafeTarEntry,
  assertSafeZipEntry,
  isZipSymlink,
} from './archive-extract-guard.mjs'

test('rejects unsafe archive entry paths', () => {
  assert.throws(() => assertSafeArchivePath('../escape.txt', 'scripts/dist', '.zip'), /Unsafe \.zip entry path/)
  assert.throws(() => assertSafeArchivePath('nested/../../escape.txt', 'scripts/dist', '.tar.gz'), /Unsafe \.tar\.gz entry path/)
  assert.throws(() => assertSafeArchivePath('/etc/passwd', 'scripts/dist', '.zip'), /Unsafe \.zip entry path/)
  assert.throws(
    () => assertSafeArchivePath('C:/Windows/System32/drivers/etc/hosts', 'scripts/dist', '.zip'),
    /Unsafe \.zip entry path/
  )
  assert.throws(() => assertSafeArchivePath('..\\escape.txt', 'scripts/dist', '.zip'), /Unsafe \.zip entry path/)
  assert.doesNotThrow(() => assertSafeArchivePath('nested/file.txt', 'scripts/dist', '.zip'))
})

test('rejects zip symlink entries', () => {
  const symlinkMode = (0o120777 << 16) >>> 0
  assert.equal(isZipSymlink({ externalFileAttributes: symlinkMode }), true)
  assert.equal(isZipSymlink({ externalFileAttributes: (0o100644 << 16) >>> 0 }), false)
  assert.throws(
    () => assertSafeZipEntry({ path: 'nested/link', externalFileAttributes: symlinkMode }, 'scripts/dist'),
    /Unsafe \.zip entry type/
  )
  assert.doesNotThrow(() =>
    assertSafeZipEntry({ path: 'nested/file.txt', externalFileAttributes: (0o100644 << 16) >>> 0 }, 'scripts/dist')
  )
})

test('rejects tar symbolic and hard link entries', () => {
  assert.throws(
    () => assertSafeTarEntry('nested/link', { type: 'SymbolicLink' }, 'scripts/dist'),
    /Unsafe \.tar\.gz entry type/
  )
  assert.throws(
    () => assertSafeTarEntry('nested/link', { type: 'Link' }, 'scripts/dist'),
    /Unsafe \.tar\.gz entry type/
  )
  assert.doesNotThrow(() => assertSafeTarEntry('nested/file.txt', { type: 'File' }, 'scripts/dist'))
})
