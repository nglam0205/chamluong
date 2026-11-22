import { App as AntApp } from 'antd'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { Settings, Shift, ShiftInput, ShiftTemplate, TemplateInput } from '../types'
import { DEFAULT_SETTINGS } from '../lib/calc'
import {
  planBulkApply,
  planBulkLeave,
  type BulkConflictMode,
  type BulkEntry,
} from '../lib/bulk'
import { normalizeSettings, makeId } from '../lib/backup'
import {
  applyShiftChanges,
  clearShifts as dbClearShifts,
  deleteShift as dbDeleteShift,
  deleteTemplate as dbDeleteTemplate,
  listShifts,
  listTemplates,
  loadSettings,
  putShift,
  putShifts,
  putTemplate,
  replaceData,
  saveSettings as dbSaveSettings,
} from '../lib/db'
import { currentMonth, todayKey } from '../lib/format'
import { makeTemplate, sortTemplates } from '../lib/templates'

interface ShiftDrawerState {
  open: boolean
  date: string
  shift: Shift | null
}

export interface BulkApplyResult {
  added: Shift[]
  removed: Shift[]
  conflictDates: string[]
  skippedDates: string[]
  overwrittenDates: string[]
  duplicateDates: string[]
  skippedShiftCount: number
  duplicateShiftCount: number
}

export interface BulkLeaveResult {
  removed: Shift[]
  affectedDates: string[]
  requestedDates: string[]
}

interface AppContextValue {
  settings: Settings
  shifts: Shift[]
  templates: ShiftTemplate[]
  loading: boolean
  loadError: string | null
  month: string
  setMonth: (month: string) => void
  shiftDrawer: ShiftDrawerState
  openShiftDrawer: (date?: string, shift?: Shift) => void
  closeShiftDrawer: () => void
  addShift: (input: ShiftInput) => Promise<void>
  updateShift: (id: string, input: ShiftInput) => Promise<void>
  deleteShift: (id: string) => Promise<void>
  applyBulkShifts: (
    entries: BulkEntry[],
    conflictMode: BulkConflictMode,
  ) => Promise<BulkApplyResult>
  undoBulkShifts: (result: BulkApplyResult) => Promise<void>
  applyBulkLeave: (dates: string[]) => Promise<BulkLeaveResult>
  undoBulkLeave: (result: BulkLeaveResult) => Promise<void>
  addTemplate: (input: TemplateInput) => Promise<void>
  updateTemplate: (id: string, input: TemplateInput) => Promise<void>
  deleteTemplate: (id: string) => Promise<void>
  saveSettings: (next: Settings) => Promise<void>
  importData: (
    nextSettings: Settings,
    nextShifts: Shift[],
    nextTemplates?: ShiftTemplate[] | null,
  ) => Promise<void>
  clearAllShifts: () => Promise<void>
}

const AppContext = createContext<AppContextValue | null>(null)

function sortShifts(shifts: Shift[]): Shift[] {
  return [...shifts].sort(
    (a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start),
  )
}

export function AppProvider({ children }: { children: ReactNode }) {
  const { message } = AntApp.useApp()
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const [shifts, setShifts] = useState<Shift[]>([])
  const [templates, setTemplates] = useState<ShiftTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [month, setMonth] = useState(currentMonth())
  const [shiftDrawer, setShiftDrawer] = useState<ShiftDrawerState>({
    open: false,
    date: todayKey(),
    shift: null,
  })

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const [storedShifts, storedSettings, storedTemplates] = await Promise.all([
          listShifts(),
          loadSettings(),
          listTemplates(),
        ])
        if (cancelled) return
        setShifts(sortShifts(storedShifts))
        if (storedSettings) setSettings(normalizeSettings(storedSettings))
        setTemplates(sortTemplates(storedTemplates))
      } catch (error) {
        if (!cancelled) {
          setLoadError(error instanceof Error ? error.message : 'Không tải được dữ liệu')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [])

  const openShiftDrawer = useCallback((date?: string, shift?: Shift) => {
    if (shift) {
      setShiftDrawer({ open: true, date: shift.date, shift })
      setMonth(shift.date.slice(0, 7))
    } else {
      setShiftDrawer({ open: true, date: date ?? todayKey(), shift: null })
      if (date) setMonth(date.slice(0, 7))
    }
  }, [])

  const closeShiftDrawer = useCallback(() => {
    setShiftDrawer((prev) => ({ ...prev, open: false }))
  }, [])

  const addShift = useCallback(
    async (input: ShiftInput) => {
      const now = Date.now()
      const shift: Shift = {
        id: makeId(),
        ...input,
        rateOverride: input.rateOverride ?? null,
        note: input.note?.trim() ?? '',
        createdAt: now,
        updatedAt: now,
      }
      await putShift(shift)
      setShifts((prev) => sortShifts([...prev, shift]))
      message.success('Đã thêm ca làm')
    },
    [message],
  )

  const updateShift = useCallback(
    async (id: string, input: ShiftInput) => {
      const current = shifts.find((item) => item.id === id)
      if (!current) throw new Error('Không tìm thấy ca làm')
      const next: Shift = {
        ...current,
        ...input,
        rateOverride: input.rateOverride ?? null,
        note: input.note?.trim() ?? '',
        updatedAt: Date.now(),
      }
      await putShift(next)
      setShifts((prev) => sortShifts(prev.map((item) => (item.id === id ? next : item))))
      message.success('Đã cập nhật ca làm')
    },
    [message, shifts],
  )

  const deleteShift = useCallback(
    async (id: string) => {
      await dbDeleteShift(id)
      setShifts((prev) => prev.filter((item) => item.id !== id))
      message.success('Đã xóa ca làm')
    },
    [message],
  )

  const applyBulkShifts = useCallback(
    async (
      entries: BulkEntry[],
      conflictMode: BulkConflictMode,
    ): Promise<BulkApplyResult> => {
      const plan = planBulkApply(entries, shifts, conflictMode)
      const now = Date.now()
      const added: Shift[] = plan.additions.map((input) => ({
        id: makeId(),
        ...input,
        rateOverride: input.rateOverride ?? null,
        note: input.note?.trim() ?? '',
        createdAt: now,
        updatedAt: now,
      }))
      const removed = plan.deletions
      await applyShiftChanges(added, removed.map((shift) => shift.id))
      if (added.length > 0 || removed.length > 0) {
        const removedIds = new Set(removed.map((shift) => shift.id))
        setShifts((prev) =>
          sortShifts([...prev.filter((shift) => !removedIds.has(shift.id)), ...added]),
        )
      }
      if (added.length > 0) {
        message.success(`Đã thêm ${added.length} ca làm`)
      }
      return {
        added,
        removed,
        conflictDates: plan.conflictDates,
        skippedDates: plan.skippedDates,
        overwrittenDates: plan.overwrittenDates,
        duplicateDates: plan.duplicateDates,
        skippedShiftCount: plan.skippedShiftCount,
        duplicateShiftCount: plan.duplicateShiftCount,
      }
    },
    [message, shifts],
  )

  const applyBulkLeave = useCallback(
    async (dates: string[]): Promise<BulkLeaveResult> => {
      const plan = planBulkLeave(dates, shifts)
      if (plan.deletions.length > 0) {
        await applyShiftChanges([], plan.deletions.map((shift) => shift.id))
        const removedIds = new Set(plan.deletions.map((shift) => shift.id))
        setShifts((prev) => prev.filter((shift) => !removedIds.has(shift.id)))
        message.success(
          `Đã đánh dấu nghỉ ${plan.affectedDates.length} ngày (${plan.deletions.length} ca)`,
        )
      }
      return {
        removed: plan.deletions,
        affectedDates: plan.affectedDates,
        requestedDates: plan.dates,
      }
    },
    [message, shifts],
  )

  const undoBulkLeave = useCallback(
    async (result: BulkLeaveResult) => {
      if (result.removed.length === 0) return
      await putShifts(result.removed)
      setShifts((prev) => sortShifts([...prev, ...result.removed]))
      message.success('Đã hoàn tác đánh dấu nghỉ')
    },
    [message],
  )

  const undoBulkShifts = useCallback(
    async (result: BulkApplyResult) => {
      const addedIds = new Set(result.added.map((shift) => shift.id))
      const removedIds = new Set(result.removed.map((shift) => shift.id))
      await applyShiftChanges(
        result.removed,
        result.added.map((shift) => shift.id),
      )
      setShifts((prev) =>
        sortShifts([
          ...prev.filter((shift) => !addedIds.has(shift.id) && !removedIds.has(shift.id)),
          ...result.removed,
        ]),
      )
      message.success('Đã hoàn tác nhập ca hàng loạt')
    },
    [message],
  )

  const addTemplate = useCallback(async (input: TemplateInput) => {
    const template = makeTemplate(input)
    await putTemplate(template)
    setTemplates((prev) => sortTemplates([...prev, template]))
  }, [])

  const updateTemplate = useCallback(
    async (id: string, input: TemplateInput) => {
      const current = templates.find((item) => item.id === id)
      if (!current) throw new Error('Không tìm thấy mẫu ca')
      const template: ShiftTemplate = {
        ...current,
        ...input,
        name: input.name.trim(),
      }
      await putTemplate(template)
      setTemplates((prev) =>
        sortTemplates(prev.map((item) => (item.id === id ? template : item))),
      )
    },
    [templates],
  )

  const deleteTemplate = useCallback(async (id: string) => {
    await dbDeleteTemplate(id)
    setTemplates((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const saveSettings = useCallback(async (next: Settings) => {
    await dbSaveSettings(next)
    setSettings(next)
  }, [])

  const importData = useCallback(
    async (
      nextSettings: Settings,
      nextShifts: Shift[],
      nextTemplates?: ShiftTemplate[] | null,
    ) => {
      await replaceData(nextShifts, nextSettings, nextTemplates)
      setSettings(nextSettings)
      setShifts(sortShifts(nextShifts))
      if (nextTemplates) setTemplates(sortTemplates(nextTemplates))
    },
    [],
  )

  const clearAllShifts = useCallback(async () => {
    await dbClearShifts()
    setShifts([])
  }, [])

  const value = useMemo<AppContextValue>(
    () => ({
      settings,
      shifts,
      templates,
      loading,
      loadError,
      month,
      setMonth,
      shiftDrawer,
      openShiftDrawer,
      closeShiftDrawer,
      addShift,
      updateShift,
      deleteShift,
      applyBulkShifts,
      undoBulkShifts,
      applyBulkLeave,
      undoBulkLeave,
      addTemplate,
      updateTemplate,
      deleteTemplate,
      saveSettings,
      importData,
      clearAllShifts,
    }),
    [
      settings,
      shifts,
      templates,
      loading,
      loadError,
      month,
      shiftDrawer,
      openShiftDrawer,
      closeShiftDrawer,
      addShift,
      updateShift,
      deleteShift,
      applyBulkShifts,
      undoBulkShifts,
      applyBulkLeave,
      undoBulkLeave,
      addTemplate,
      updateTemplate,
      deleteTemplate,
      saveSettings,
      importData,
      clearAllShifts,
    ],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp(): AppContextValue {
  const value = useContext(AppContext)
  if (!value) throw new Error('useApp phải dùng trong AppProvider')
  return value
}
