import {
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  FileExcelOutlined,
  FileImageOutlined,
  FilePdfOutlined,
  FileTextOutlined,
  MessageOutlined,
  PlusOutlined,
} from '@ant-design/icons'
import {
  App as AntApp,
  Button,
  Card,
  Checkbox,
  Drawer,
  Dropdown,
  Empty,
  Grid,
  List,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  type TableProps,
} from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useApp } from '../context/AppContext'
import {
  computePeriod,
  SHIFT_TYPES,
  shiftTypeMeta,
  timeToMinutes,
} from '../lib/calc'
import {
  formatDate,
  formatDuration,
  formatHours,
  formatMoney,
  monthLabel,
  weekday,
} from '../lib/format'
import { formatClockRange } from '../lib/time'
import {
  DETAIL_COLUMN_KEYS,
  EXPORT_COLUMN_GROUPS,
  REPORT_COLUMN_KEYS,
  clearExportColumns,
  defaultExportSelection,
  exportCsv,
  exportPng,
  exportXlsx,
  normalizeExportSelection,
  printPayroll,
  selectAllExportColumns,
  type ExportColumnSelection,
} from '../lib/export'
import type { Settings, ShiftCalc, ShiftType } from '../types'
import SmartRangePicker, { type RangePreset } from './SmartRangePicker'
import PayrollReport from './PayrollReport'
import AttendanceTextModal from './AttendanceTextModal'
import MobilePayrollSummary from './MobilePayrollSummary'

const { Text, Title } = Typography

interface Row {
  key: string
  date: string
  calc: ShiftCalc
}

const EXPORT_SELECTION_STORAGE_KEY = 'chamluong-export-columns'

function loadExportSelection(settings: Settings): ExportColumnSelection {
  if (typeof localStorage === 'undefined') return defaultExportSelection(settings)
  try {
    const raw = localStorage.getItem(EXPORT_SELECTION_STORAGE_KEY)
    if (!raw) return defaultExportSelection(settings)
    return normalizeExportSelection(
      JSON.parse(raw) as Partial<ExportColumnSelection>,
      settings,
    )
  } catch {
    return defaultExportSelection(settings)
  }
}

export default function HistoryPage() {
  const { shifts, settings, month, openShiftDrawer, deleteShift } = useApp()
  const { modal, message } = AntApp.useApp()
  const screens = Grid.useBreakpoint()
  const isMobile = !screens.md
  const pngRef = useRef<HTMLDivElement>(null)

  const monthStart = useMemo(() => dayjs(`${month}-01`).startOf('month'), [month])
  const [range, setRange] = useState<[Dayjs, Dayjs]>([
    monthStart,
    monthStart.endOf('month'),
  ])
  const [typeFilter, setTypeFilter] = useState<ShiftType | 'all'>('all')
  const [textOpen, setTextOpen] = useState(false)
  const [fullPayrollOpen, setFullPayrollOpen] = useState(false)
  const [exportFormat, setExportFormat] = useState<'excel' | 'csv' | 'pdf' | 'png'>('excel')
  const [exportOpen, setExportOpen] = useState(false)
  const [exportSelection, setExportSelection] = useState<ExportColumnSelection>(() =>
    loadExportSelection(settings),
  )

  useEffect(() => {
    const start = dayjs(`${month}-01`).startOf('month')
    setRange([start, start.endOf('month')])
  }, [month])

  useEffect(() => {
    setExportSelection((current) => normalizeExportSelection(current, settings))
  }, [settings])

  useEffect(() => {
    try {
      localStorage.setItem(EXPORT_SELECTION_STORAGE_KEY, JSON.stringify(exportSelection))
    } catch {
      // Trình duyệt chặn localStorage — bỏ qua, lựa chọn vẫn dùng trong phiên này.
    }
  }, [exportSelection])

  const monthShifts = useMemo(
    () => shifts.filter((shift) => shift.date.startsWith(month)),
    [shifts, month],
  )
  const monthSummary = useMemo(
    () => computePeriod(monthShifts, settings),
    [monthShifts, settings],
  )

  const filteredShifts = useMemo(() => {
    const from = range[0].startOf('day')
    const to = range[1].endOf('day')
    return shifts.filter((shift) => {
      const date = dayjs(shift.date)
      if (date.isBefore(from, 'day') || date.isAfter(to, 'day')) return false
      if (typeFilter !== 'all' && shift.type !== typeFilter) return false
      return true
    })
  }, [range, shifts, typeFilter])

  const filteredSummary = useMemo(
    () => computePeriod(filteredShifts, settings),
    [filteredShifts, settings],
  )

  const rows = useMemo<Row[]>(() => {
    const list: Row[] = filteredSummary.days.flatMap((day) =>
      day.shifts.map((item) => ({ key: item.shift.id, date: day.date, calc: item })),
    )
    list.sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        timeToMinutes(b.calc.shift.start) - timeToMinutes(a.calc.shift.start),
    )
    return list
  }, [filteredSummary.days])

  const handleDelete = useCallback(
    (row: Row) => {
      const { shift } = row.calc
      modal.confirm({
        title: 'Xóa ca làm này?',
        content: `${shift.name} · ${weekday(row.date)}, ${formatDate(row.date)} (${shift.start}–${shift.end})`,
        okText: 'Xóa ca',
        cancelText: 'Hủy',
        okButtonProps: { danger: true },
        onOk: () => deleteShift(shift.id),
      })
    },
    [deleteShift, modal],
  )

  const columns: TableProps<Row>['columns'] = useMemo(() => [
    {
      title: 'Ngày',
      key: 'date',
      width: 118,
      sorter: (a, b) => a.date.localeCompare(b.date),
      render: (_, row) => (
        <div className="date-cell">
          <Text strong>{formatDate(row.date)}</Text>
          <Text type="secondary">{weekday(row.date)}</Text>
        </div>
      ),
    },
    {
      title: 'Ca làm',
      key: 'shift',
      width: 210,
      render: (_, row) => {
        const meta = shiftTypeMeta(row.calc.shift.type)
        return (
          <div className="shift-cell">
            <Text strong>{row.calc.shift.name}</Text>
            <span>
              <Tag color={meta.color} bordered={false}>
                {meta.label}
              </Tag>
              {row.calc.shift.rateOverride != null && (
                <Tag bordered={false} color="gold">
                  Lương riêng
                </Tag>
              )}
            </span>
          </div>
        )
      },
    },
    {
      title: 'Giờ làm',
      key: 'time',
      width: 165,
      render: (_, row) => (
        <div className="date-cell">
          <Text>{formatClockRange(row.calc.shift.start, row.calc.shift.end)}</Text>
          <Text type="secondary">{formatDuration(row.calc.workedMinutes)}</Text>
        </div>
      ),
    },
    {
      title: 'Giờ thường',
      key: 'normal',
      width: 108,
      responsive: ['md'],
      align: 'right',
      sorter: (a, b) => a.calc.normalMinutes - b.calc.normalMinutes,
      render: (_, row) => formatHours(row.calc.normalMinutes),
    },
    {
      title: 'Tăng ca',
      key: 'overtime',
      width: 100,
      responsive: ['md'],
      align: 'right',
      sorter: (a, b) => a.calc.overtimeMinutes - b.calc.overtimeMinutes,
      render: (_, row) =>
        row.calc.overtimeMinutes > 0 ? (
          <Tag color="orange" bordered={false}>
            {formatHours(row.calc.overtimeMinutes)}
          </Tag>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
    {
      title: 'Lương ca',
      key: 'wage',
      width: 132,
      align: 'right',
      sorter: (a, b) => a.calc.wage - b.calc.wage,
      render: (_, row) => (
        <Text strong className="money">
          {formatMoney(row.calc.wage, settings.currency)}
        </Text>
      ),
    },
    {
      title: 'Ghi chú',
      key: 'note',
      width: 170,
      ellipsis: true,
      render: (_, row) =>
        row.calc.shift.note ? (
          <Text type="secondary">{row.calc.shift.note}</Text>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
    {
      title: '',
      key: 'actions',
      width: 88,
      align: 'right',
      render: (_, row) => (
        <Space size={2}>
          <Button
            type="text"
            icon={<EditOutlined />}
            aria-label="Sửa ca"
            onClick={() => openShiftDrawer(row.date, row.calc.shift)}
          />
          <Button
            type="text"
            danger
            icon={<DeleteOutlined />}
            aria-label="Xóa ca"
            onClick={() => handleDelete(row)}
          />
        </Space>
      ),
    },
  ], [handleDelete, openShiftDrawer, settings.currency])

  const openFullPayroll = useCallback(() => setFullPayrollOpen(true), [])

  const visibleExportGroups = useMemo(() => {
    if (exportFormat === 'excel') return EXPORT_COLUMN_GROUPS
    const allowed = exportFormat === 'csv' ? DETAIL_COLUMN_KEYS : REPORT_COLUMN_KEYS
    return EXPORT_COLUMN_GROUPS.map((group) => ({
      ...group,
      columns: group.columns.filter((column) => allowed.includes(column.key)),
    })).filter((group) => group.columns.length > 0)
  }, [exportFormat])

  const runExport = async (
    key: string,
    selection?: ExportColumnSelection,
  ): Promise<boolean> => {
    const chosen = normalizeExportSelection(selection ?? exportSelection, settings)
    try {
      if (key === 'excel') {
        await exportXlsx(
          monthSummary,
          settings,
          monthLabel(month),
          `bang-luong-${month}.xlsx`,
          chosen,
        )
        message.success('Đã xuất Excel')
      } else if (key === 'csv') {
        exportCsv(
          filteredShifts,
          settings,
          `cham-cong-${range[0].format('YYYYMMDD')}-${range[1].format('YYYYMMDD')}.csv`,
          chosen,
        )
        message.success('Đã xuất CSV')
      } else if (key === 'png') {
        if (!pngRef.current) throw new Error('Không tìm thấy bảng lương')
        const hide = message.loading('Đang tạo ảnh bảng lương…', 0)
        try {
          await exportPng(pngRef.current, `bang-luong-${month}.png`)
          hide()
          message.success('Đã xuất ảnh PNG')
        } catch (error) {
          hide()
          throw error
        }
      } else if (key === 'pdf') {
        setTimeout(() => printPayroll(), 50)
        message.info('Chọn “Lưu dưới dạng PDF” trong hộp thoại in')
      } else if (key === 'text') {
        setTextOpen(true)
      }
      return true
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Xuất dữ liệu thất bại')
      return false
    }
  }

  const handleExport = (key: string) => {
    if (key === 'excel' || key === 'csv' || key === 'pdf' || key === 'png') {
      setExportFormat(key)
      setExportOpen(true)
      return
    }
    void runExport(key)
  }

  const handleConfirmExport = async () => {
    const ok = await runExport(exportFormat, exportSelection)
    if (ok) setExportOpen(false)
  }

  const exportMenu = {
    items: [
      {
        key: 'excel',
        icon: <FileExcelOutlined />,
        label: `Excel bảng lương ${monthLabel(month)}`,
      },
      { key: 'png', icon: <FileImageOutlined />, label: 'Ảnh PNG bảng lương' },
      { key: 'pdf', icon: <FilePdfOutlined />, label: 'In / Lưu PDF' },
      { type: 'divider' as const },
      {
        key: 'text',
        icon: <MessageOutlined />,
        label: 'Bảng công dạng tin nhắn',
      },
      { key: 'csv', icon: <FileTextOutlined />, label: 'CSV dữ liệu đang lọc' },
    ],
    onClick: ({ key }: { key: string }) => {
      handleExport(key)
    },
  }

  const presets: RangePreset[] = useMemo(
    () => [
      { label: 'Tháng đang xem', value: [monthStart, monthStart.endOf('month')] },
      {
        label: 'Tháng trước',
        value: [monthStart.subtract(1, 'month'), monthStart.subtract(1, 'month').endOf('month')],
      },
      { label: '7 ngày qua', value: [dayjs().subtract(6, 'day'), dayjs()] },
      { label: 'Hôm nay', value: [dayjs(), dayjs()] },
    ],
    [monthStart],
  )

  const exportTitle = {
    excel: 'Chọn cột xuất Excel',
    csv: 'Chọn cột xuất CSV',
    pdf: 'Chọn cột in / lưu PDF',
    png: 'Chọn cột xuất ảnh PNG',
  }[exportFormat]

  const exportOkText = {
    excel: 'Xuất Excel',
    csv: 'Xuất CSV',
    pdf: 'In / Lưu PDF',
    png: 'Xuất ảnh PNG',
  }[exportFormat]

  return (
    <div className="page history-page">
      <div className="page-heading">
        <div>
          <Title level={3} className="page-title">
            Lịch sử chấm công
          </Title>
          <Text type="secondary">
            {formatDate(range[0].format('YYYY-MM-DD'))} –{' '}
            {formatDate(range[1].format('YYYY-MM-DD'))} · {filteredSummary.shiftCount} ca
          </Text>
        </div>
        <Space wrap>
          <Dropdown menu={exportMenu} trigger={['click']} placement="bottomRight">
            <Button icon={<DownloadOutlined />}>Xuất báo cáo</Button>
          </Dropdown>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => openShiftDrawer(dayjs().format('YYYY-MM-DD'))}
          >
            Thêm ca
          </Button>
        </Space>
      </div>

      <Card className="filter-card">
        <div className="filter-bar">
          <SmartRangePicker value={range} onChange={setRange} presets={presets} />
          <Select
            value={typeFilter}
            onChange={setTypeFilter}
            style={{ width: isMobile ? '100%' : 180 }}
            options={[
              { value: 'all', label: 'Tất cả loại ca' },
              ...SHIFT_TYPES.map((type) => ({
                value: type.value,
                label: (
                  <span className="select-option">
                    <i className="dot" style={{ background: type.color }} />
                    {type.label}
                  </span>
                ),
              })),
            ]}
          />
          <div className="filter-total">
            <span>Tổng:</span>
            <strong>
              {filteredSummary.workdays} ngày · {formatHours(filteredSummary.workedMinutes)}
            </strong>
          </div>
        </div>
      </Card>

      <div className="range-stats">
        <div>
          <span>Số ca</span>
          <strong>{filteredSummary.shiftCount}</strong>
        </div>
        <div>
          <span>Ngày công</span>
          <strong>{filteredSummary.workdays}</strong>
        </div>
        <div>
          <span>Giờ làm</span>
          <strong>{formatHours(filteredSummary.workedMinutes)}</strong>
        </div>
        <div>
          <span>Tăng ca</span>
          <strong>{formatHours(filteredSummary.overtimeMinutes)}</strong>
        </div>
        <div>
          <span>Thu nhập</span>
          <strong>{formatMoney(filteredSummary.totalWage, settings.currency)}</strong>
        </div>
      </div>

      <Card
        className="table-card"
        title="Danh sách ca làm"
        extra={<Text type="secondary">{rows.length} ca</Text>}
      >
        {rows.length === 0 ? (
          <Empty description="Không có ca làm trong khoảng thời gian này">
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => openShiftDrawer(dayjs().format('YYYY-MM-DD'))}
            >
              Thêm ca
            </Button>
          </Empty>
        ) : isMobile ? (
          <List
            dataSource={rows}
            pagination={{ pageSize: 12, size: 'small', showSizeChanger: false }}
            renderItem={(row) => {
              const meta = shiftTypeMeta(row.calc.shift.type)
              return (
                <List.Item
                  className="mobile-shift-item"
                  actions={[
                    <Button
                      key="edit"
                      type="text"
                      icon={<EditOutlined />}
                      aria-label="Sửa ca"
                      onClick={() => openShiftDrawer(row.date, row.calc.shift)}
                    />,
                    <Button
                      key="delete"
                      type="text"
                      danger
                      icon={<DeleteOutlined />}
                      aria-label="Xóa ca"
                      onClick={() => handleDelete(row)}
                    />,
                  ]}
                >
                  <div className="mobile-shift-main">
                    <Space size={6} wrap>
                      <Text strong>{formatDate(row.date)}</Text>
                      <Text type="secondary">{weekday(row.date)}</Text>
                      <Tag color={meta.color} bordered={false}>
                        {meta.label}
                      </Tag>
                    </Space>
                    <Text strong>{row.calc.shift.name}</Text>
                    <Text type="secondary">
                      {formatClockRange(row.calc.shift.start, row.calc.shift.end)} ·{' '}
                      {formatDuration(row.calc.workedMinutes)}
                      {row.calc.overtimeMinutes > 0
                        ? ` · TC ${formatDuration(row.calc.overtimeMinutes)}`
                        : ''}
                    </Text>
                    <Text strong className="money">
                      {formatMoney(row.calc.wage, settings.currency)}
                    </Text>
                  </div>
                </List.Item>
              )
            }}
          />
        ) : (
          <Table<Row>
            rowKey="key"
            columns={columns}
            dataSource={rows}
            size="middle"
            scroll={{ x: 965 }}
            pagination={{ pageSize: 15, showSizeChanger: false }}
            summary={() => (
              <Table.Summary fixed>
                <Table.Summary.Row>
                  <Table.Summary.Cell index={0} colSpan={2}>
                    <Text strong>Tổng cộng</Text>
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={2}>
                    <Text type="secondary">{filteredSummary.shiftCount} ca</Text>
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={3} align="right">
                    <Text strong>{formatHours(filteredSummary.normalMinutes)}</Text>
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={4} align="right">
                    <Text strong>{formatHours(filteredSummary.overtimeMinutes)}</Text>
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={5} align="right">
                    <Text strong className="money">
                      {formatMoney(
                        filteredSummary.basePay + filteredSummary.overtimePay,
                        settings.currency,
                      )}
                    </Text>
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={6} colSpan={2}>
                    <Text type="secondary">
                      Tổng {formatMoney(filteredSummary.totalWage, settings.currency)}
                    </Text>
                  </Table.Summary.Cell>
                </Table.Summary.Row>
              </Table.Summary>
            )}
          />
        )}
      </Card>

      <Card
        className="payroll-card"
        title={`Bảng lương ${monthLabel(month)}`}
        extra={
          <Space>
            <Tag bordered={false} color="blue">
              PNG
            </Tag>
            <Tag bordered={false} color="red">
              PDF
            </Tag>
            <Tag bordered={false} color="green">
              Excel
            </Tag>
          </Space>
        }
      >
        {isMobile ? (
          <MobilePayrollSummary
            summary={monthSummary}
            settings={settings}
            onOpenFull={openFullPayroll}
          />
        ) : (
          <div className="payroll-scroll">
            <PayrollReport
              settings={settings}
              summary={monthSummary}
              month={month}
              columns={exportSelection}
            />
          </div>
        )}
      </Card>

      <Drawer
        open={fullPayrollOpen}
        onClose={() => setFullPayrollOpen(false)}
        width="100%"
        title={`Bảng lương ${monthLabel(month)}`}
      >
        <div className="payroll-scroll">
          <PayrollReport
            settings={settings}
            summary={monthSummary}
            month={month}
            columns={exportSelection}
          />
        </div>
      </Drawer>

      <Modal
        open={exportOpen}
        onCancel={() => setExportOpen(false)}
        onOk={() => void handleConfirmExport()}
        title={exportTitle}
        okText={exportOkText}
        cancelText="Hủy"
        width={620}
      >
        <Space direction="vertical" size={14} style={{ width: '100%' }}>
          <Text type="secondary">
            Chọn các cột cần đưa vào báo cáo. Cột <Text strong>Làm</Text> và{' '}
            <Text strong>Về</Text> là giờ bắt đầu và kết thúc ca. Ca qua đêm có giờ Về
            kèm <Text strong>(+1)</Text> và cột <Text strong>Qua đêm</Text> = Có — kết
            thúc vào ngày hôm sau.
          </Text>
          {exportFormat === 'excel' && (
            <Text type="secondary">
              Cột “Số ca” chỉ có trong sheet Bảng lương; “Ca”, “Loại ca”, “Giờ làm”,
              “Ghi chú” chỉ có trong sheet Chi tiết ca.
            </Text>
          )}
          {visibleExportGroups.map((group) => (
            <div key={group.key}>
              <Text strong>{group.label}</Text>
              <div className="export-column-grid">
                {group.columns.map((column) => {
                  const disabled =
                    column.key === 'date' ||
                    (column.requiresOvertime && settings.overtimeEnabled === false)
                  return (
                    <Checkbox
                      key={column.key}
                      checked={exportSelection[column.key]}
                      disabled={disabled}
                      onChange={(event) =>
                        setExportSelection((current) =>
                          normalizeExportSelection(
                            { ...current, [column.key]: event.target.checked },
                            settings,
                          ),
                        )
                      }
                    >
                      {column.label}
                    </Checkbox>
                  )
                })}
              </div>
            </div>
          ))}
          <Space wrap>
            <Button
              size="small"
              onClick={() => setExportSelection(defaultExportSelection(settings))}
            >
              Mặc định
            </Button>
            <Button
              size="small"
              onClick={() => setExportSelection(selectAllExportColumns(settings))}
            >
              Chọn tất cả
            </Button>
            <Button
              size="small"
              onClick={() => setExportSelection(clearExportColumns(settings))}
            >
              Bỏ chọn
            </Button>
          </Space>
        </Space>
      </Modal>

      <AttendanceTextModal
        open={textOpen}
        defaultMonth={month}
        onClose={() => setTextOpen(false)}
      />

      <div className="png-export-node" ref={pngRef} aria-hidden>
        <PayrollReport
          settings={settings}
          summary={monthSummary}
          month={month}
          columns={exportSelection}
        />
      </div>

      {createPortal(
        <div className="print-root">
          <PayrollReport
            settings={settings}
            summary={monthSummary}
            month={month}
            columns={exportSelection}
          />
        </div>,
        document.body,
      )}
    </div>
  )
}
