import { afterEach, describe, expect, it, vi } from 'vitest'
import { copyTextToClipboard } from './clipboard'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('copyTextToClipboard', () => {
  it('dùng Clipboard API khi có secure context', async () => {
    const writeText = vi.fn(async () => undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    vi.stubGlobal('window', { isSecureContext: true })

    await expect(copyTextToClipboard('xin chào')).resolves.toBe(true)
    expect(writeText).toHaveBeenCalledWith('xin chào')
  })

  it('fallback execCommand trên trình duyệt hoặc http cũ', async () => {
    const execCommand = vi.fn(() => true)
    const textarea = {
      value: '',
      style: {} as Record<string, string>,
      contentEditable: '',
      readOnly: false,
      setAttribute: vi.fn(),
      focus: vi.fn(),
      select: vi.fn(),
      setSelectionRange: vi.fn(),
      remove: vi.fn(),
    }
    const appendChild = vi.fn()

    vi.stubGlobal('navigator', {})
    vi.stubGlobal('window', { isSecureContext: false })
    vi.stubGlobal('document', {
      createElement: vi.fn(() => textarea),
      body: { appendChild },
      execCommand,
      getSelection: vi.fn(() => null),
    })

    await expect(copyTextToClipboard('nội dung')).resolves.toBe(true)
    expect(textarea.value).toBe('nội dung')
    expect(appendChild).toHaveBeenCalledWith(textarea)
    expect(execCommand).toHaveBeenCalledWith('copy')
    expect(textarea.remove).toHaveBeenCalled()
  })

  it('trả false khi cả hai cách đều thất bại', async () => {
    const textarea = {
      value: '',
      style: {} as Record<string, string>,
      contentEditable: '',
      readOnly: false,
      setAttribute: vi.fn(),
      focus: vi.fn(),
      select: vi.fn(),
      setSelectionRange: vi.fn(),
      remove: vi.fn(),
    }

    vi.stubGlobal('navigator', {})
    vi.stubGlobal('window', { isSecureContext: false })
    vi.stubGlobal('document', {
      createElement: vi.fn(() => textarea),
      body: { appendChild: vi.fn() },
      execCommand: vi.fn(() => false),
      getSelection: vi.fn(() => null),
    })

    await expect(copyTextToClipboard('abc')).resolves.toBe(false)
  })
})
