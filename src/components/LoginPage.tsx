import { LockOutlined, UserOutlined } from '@ant-design/icons'
import { Alert, Button, Card, Checkbox, Form, Input, Spin, Typography } from 'antd'
import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
export default function LoginPage() {
  const { login, loading } = useAuth(); const [error, setError] = useState<string | null>(null)
  if (loading) return <div className="splash"><Spin size="large" /></div>
  return <div className="splash"><Card title="Đăng nhập Chấm công" style={{ width: 360 }}><Form initialValues={{ remember: true }} onFinish={async v => { setError(null); try { await login(v.username, v.password, v.remember !== false) } catch (e) { setError(e instanceof Error ? e.message : 'Không thể đăng nhập') } }} layout="vertical"><Typography.Paragraph type="secondary">Đăng nhập để dùng dữ liệu được lưu an toàn trên máy này.</Typography.Paragraph>{error && <Alert type="error" message={error} style={{ marginBottom: 16 }} />}<Form.Item name="username" label="Tên đăng nhập" rules={[{ required: true }]}><Input prefix={<UserOutlined />} autoComplete="username" /></Form.Item><Form.Item name="password" label="Mật khẩu" rules={[{ required: true }]}><Input.Password prefix={<LockOutlined />} autoComplete="current-password" /></Form.Item><Form.Item name="remember" valuePropName="checked"><Checkbox>Nhớ đăng nhập trên thiết bị này</Checkbox></Form.Item><Button type="primary" htmlType="submit" block>Đăng nhập</Button></Form></Card></div>
}
