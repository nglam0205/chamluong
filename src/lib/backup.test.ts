import { describe, expect, it } from 'vitest'
import { createBackup, parseBackupText } from './backup'
import { DEFAULT_SETTINGS } from './calc'
import type { Shift } from '../types'

const shift: Shift = {
  id: 's1',
  date: '2026-11-02',
  name: 'Ca sáng',
  type: 'morning',
  start: '08:00',
  end: '12:00',
  note: '',
  createdAt: 0,
  updatedAt: 0,
}

describe('backup v2', () => {
  it('xuất kèm mẫu ca và trạng thái tắt tăng ca', () => {
    const backup = createBackup(
      { ...DEFAULT_SETTINGS, overtimeEnabled: false },
      [shift],
      [{ id: 't1', name: 'Mẫu', type: 'morning', start: '08:00', end: '12:00' }],
    )
    expect(backup.version).toBe(2)
    expect(backup.templates).toHaveLength(1)

    const parsed = parseBackupText(JSON.stringify(backup))
    expect(parsed.settings.overtimeEnabled).toBe(false)
    expect(parsed.templates?.[0].name).toBe('Mẫu')
    expect(parsed.skipped).toBe(0)
  })

  it('file sao lưu cũ vẫn đọc được, mặc định bật tăng ca', () => {
    const legacy = {
      settings: { ...DEFAULT_SETTINGS, overtimeEnabled: undefined },
      shifts: [shift],
    }
    const parsed = parseBackupText(JSON.stringify(legacy))
    expect(parsed.settings.overtimeEnabled).toBe(true)
    expect(parsed.templates).toBeNull()
    expect(parsed.shifts).toHaveLength(1)
  })

  it('bỏ qua mẫu ca không hợp lệ', () => {
    const backup = {
      settings: DEFAULT_SETTINGS,
      shifts: [shift],
      templates: [
        { id: 'ok', name: 'Hợp lệ', type: 'morning', start: '08:00', end: '12:00' },
        { id: 'bad', name: 'Sai giờ', type: 'morning', start: '25:00', end: '12:00' },
      ],
    }
    const parsed = parseBackupText(JSON.stringify(backup))
    expect(parsed.templates).toHaveLength(1)
    expect(parsed.templates?.[0].id).toBe('ok')
  })
})
