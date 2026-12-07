import type { Settings, Shift, ShiftTemplate } from '../types'

let csrfToken: string | null = null
export interface AuthStatus { authenticated: boolean; username?: string }

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers)
  if (options.body) headers.set('Content-Type', 'application/json')
  if (options.method && options.method !== 'GET' && csrfToken) headers.set('X-CSRF-Token', csrfToken)
  const response = await fetch(url, { ...options, headers, credentials: 'same-origin' })
  const body = (await response.json().catch(() => ({}))) as T & { error?: string }
  if (!response.ok) throw new Error(body.error || 'Yêu cầu không thành công')
  return body
}
export async function getAuthStatus(): Promise<AuthStatus> { const data = await request<AuthStatus & { csrfToken?: string }>('/api/auth/status'); csrfToken = data.csrfToken ?? null; return data }
export async function login(username: string, password: string, remember = true): Promise<AuthStatus> { const data = await request<AuthStatus & { csrfToken: string }>('/api/auth/login', { method: 'POST', body: JSON.stringify({ username, password, remember }) }); csrfToken = data.csrfToken; return data }
export async function logout(): Promise<void> { await request('/api/auth/logout', { method: 'POST', body: '{}' }); csrfToken = null }
export async function changePassword(currentPassword: string, newPassword: string): Promise<void> { await request('/api/auth/password', { method: 'PUT', body: JSON.stringify({ currentPassword, newPassword }) }) }

interface Data { shifts: Shift[]; templates: ShiftTemplate[]; settings: Settings | null }
export async function loadData(): Promise<Data> { return request<Data>('/api/data') }
export async function putShift(shift: Shift): Promise<void> { await request('/api/shifts', { method: 'POST', body: JSON.stringify(shift) }) }
export async function deleteShift(id: string): Promise<void> { await request(`/api/shifts/${encodeURIComponent(id)}`, { method: 'DELETE', body: '{}' }) }
export async function putShifts(shifts: Shift[]): Promise<void> { await request('/api/shifts/batch', { method: 'POST', body: JSON.stringify({ shifts, deleteIds: [] }) }) }
export async function applyShiftChanges(shifts: Shift[], deleteIds: string[]): Promise<void> { await request('/api/shifts/batch', { method: 'POST', body: JSON.stringify({ shifts, deleteIds }) }) }
export async function saveSettings(settings: Settings): Promise<void> { await request('/api/settings', { method: 'PUT', body: JSON.stringify(settings) }) }
export async function clearShifts(): Promise<void> { await request('/api/shifts', { method: 'DELETE', body: '{}' }) }
export async function putTemplate(template: ShiftTemplate): Promise<void> { await request('/api/templates', { method: 'POST', body: JSON.stringify(template) }) }
export async function deleteTemplate(id: string): Promise<void> { await request(`/api/templates/${encodeURIComponent(id)}`, { method: 'DELETE', body: '{}' }) }
export async function replaceData(shifts: Shift[], settings: Settings, templates?: ShiftTemplate[] | null): Promise<void> { await request('/api/restore', { method: 'POST', body: JSON.stringify({ shifts, settings, templates }) }) }
export async function downloadBackup(): Promise<Blob> { const response = await fetch('/api/backup', { credentials: 'same-origin' }); if (!response.ok) throw new Error('Không tạo được sao lưu'); return response.blob() }

export interface TelegramChat { chatId: string; title: string; username: string; registeredAt: number }
export interface TelegramStatus {
  configured: boolean
  tokenHint: string
  enabled: boolean
  notifyTime: string
  botUsername: string
  registrationCode: string
  chats: TelegramChat[]
  lastError: string
  lastSentDate: string
  running: boolean
}
export interface TelegramSendResult { sent: number; failed: number; errors: string[] }
export type TelegramNotificationKind = 'today' | 'month' | 'payroll' | 'excel'

export async function getTelegramStatus(): Promise<TelegramStatus> { return request<TelegramStatus>('/api/telegram') }
export async function saveTelegramSettings(input: { botToken?: string; enabled: boolean; notifyTime: string }): Promise<TelegramStatus> { return request<TelegramStatus>('/api/telegram', { method: 'PUT', body: JSON.stringify(input) }) }
export async function regenerateTelegramCode(): Promise<TelegramStatus> { return request<TelegramStatus>('/api/telegram/code', { method: 'POST', body: '{}' }) }
export async function removeTelegramChat(chatId: string): Promise<TelegramStatus> { return request<TelegramStatus>(`/api/telegram/chats/${encodeURIComponent(chatId)}`, { method: 'DELETE', body: '{}' }) }
export async function clearTelegram(): Promise<TelegramStatus> { return request<TelegramStatus>('/api/telegram', { method: 'DELETE' }) }
export async function sendTelegramTest(chatId?: string): Promise<TelegramSendResult> { return request<TelegramSendResult>('/api/telegram/test', { method: 'POST', body: JSON.stringify({ chatId }) }) }
export async function sendTelegramNow(kind: TelegramNotificationKind, month?: string, chatId?: string): Promise<TelegramSendResult> { return request<TelegramSendResult>('/api/telegram/send', { method: 'POST', body: JSON.stringify({ kind, month, chatId }) }) }
