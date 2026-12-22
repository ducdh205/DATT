import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

// jsdom gaps used by the detail page: modal <dialog>, IntersectionObserver, scrollIntoView.
if (!HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.open = false
    this.dispatchEvent(new Event('close'))
  }
}
if (!('IntersectionObserver' in window)) {
  class NoopObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return []
    }
  }
  vi.stubGlobal('IntersectionObserver', NoopObserver)
}
Element.prototype.scrollIntoView ??= () => {}
// jsdom only logs "not implemented" for these.
HTMLMediaElement.prototype.play = async () => {}
HTMLMediaElement.prototype.pause = () => {}

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.restoreAllMocks()
})
