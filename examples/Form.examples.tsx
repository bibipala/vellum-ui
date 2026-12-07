import { Button, Form, Inline, Input, Select, Stack, Switch, Text } from 'vellum-ui'

/**
 * Basic usage
 * Put fields in `Form.Item` and declare validation with `rules`; on submit, `onFinish` receives the values of all
 * fields.
 * @zh 基本用法
 * 字段放在 Form.Item 中，`rules` 声明校验；提交时 `onFinish` 收到全部字段值。
 */
export function Basic() {
  return (
    <Form layout="vertical" onFinish={() => {}}>
      <Form.Item
        label="Project name"
        name="name"
        rules={[{ required: true, message: 'Enter a name' }]}
      >
        <Input placeholder="For example: Website redesign" />
      </Form.Item>
      <Form.Item label="Visibility" name="visibility" initialValue="team">
        <Select
          options={[
            { value: 'team', label: 'Team only' },
            { value: 'public', label: 'Public' },
          ]}
        />
      </Form.Item>
      <Form.Item label="Notifications" name="notify" valuePropName="checked" initialValue>
        <Switch />
      </Form.Item>
      <Button variant="primary" type="submit">
        Save
      </Button>
    </Form>
  )
}

/**
 * Form instance
 * `Form.useForm()` returns an instance that validates and submits the form from outside, such as the confirm
 * button of a dialog.
 * @zh 表单实例
 * `Form.useForm()` 取得实例，在弹窗的确认按钮等表单外部触发校验与提交。
 * @section Advanced
 */
export function WithInstance() {
  const [form] = Form.useForm<{ title: string }>()
  return (
    <Form form={form} layout="vertical">
      <Form.Item
        label="Task name"
        name="title"
        rules={[{ required: true, message: 'Enter a task name' }]}
      >
        <Input />
      </Form.Item>
      <Inline>
        <Button variant="primary" onClick={() => form.submit()}>
          Submit
        </Button>
        <Button onClick={() => form.resetFields()}>Reset</Button>
      </Inline>
    </Form>
  )
}

/**
 * Dynamic list and watched values
 * Use `Form.List` for repeatable rows and `Form.useWatch` to react to a field's current value.
 * @zh 动态列表与字段监听
 * 用 `Form.List` 管理可增删的列表项，用 `Form.useWatch` 响应某个字段的当前值。
 * @section Advanced
 */
export function DynamicList() {
  const [form] = Form.useForm<{ members: string[] }>()
  const members = Form.useWatch<string[] | undefined>('members', form) ?? []
  return (
    <Form form={form} initialValues={{ members: ['Alex Morgan'] }}>
      <Form.List name="members">
        {(fields, { add, remove }) => (
          <Stack gap={2}>
            {fields.map((field) => (
              <Inline key={field.key} gap={2} align="start">
                <Form.Item
                  name={field.name}
                  rules={[{ required: true, message: 'Enter a member name' }]}
                >
                  <Input placeholder="Member name" />
                </Form.Item>
                <Button onClick={() => remove(field.name)}>Remove</Button>
              </Inline>
            ))}
            <Inline gap={3} align="center">
              <Button onClick={() => add('')}>Add member</Button>
              <Text tone="secondary" size="sm">
                {members.length} members
              </Text>
            </Inline>
          </Stack>
        )}
      </Form.List>
    </Form>
  )
}
