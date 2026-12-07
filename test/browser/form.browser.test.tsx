/**
 * Form 在真实浏览器中的校验时机（docs/11 §6.2「表单」）：失焦时校验；出错后该字段改为随输入校验；
 * 错误显示在字段下方；提交时聚焦到第一个错误字段。
 */
import { createRef, type Ref } from 'react'
import { describe, expect, it, vi } from 'vitest'
import {
  Button,
  ColorPicker,
  Form,
  type FormInstance,
  Input,
  Segmented,
  Select,
  Slider,
  Upload,
} from '../../src/index.ts'
import { focused, page, render, userEvent } from './render.tsx'

const errorsOf = (name: string) =>
  [
    ...(page
      .getByLabelText(name)
      .element()
      .closest('.ant-form-item')
      ?.querySelectorAll('.ant-form-item-explain-error') ?? []),
  ].map((e) => e.textContent)

function Demo(props: { onFinish?: (v: unknown) => void }) {
  return (
    <Form layout="vertical" onFinish={props.onFinish}>
      <Form.Item label="Name" name="name" rules={[{ required: true, message: 'Enter a name' }]}>
        <Input />
      </Form.Item>
      <Form.Item
        label="Code"
        name="code"
        rules={[{ pattern: /^[a-z]+$/, message: 'Lowercase letters only' }]}
      >
        <Input />
      </Form.Item>
      <Form.Item label="Owner" name="owner" rules={[{ required: true, message: 'Enter an owner' }]}>
        <Input />
      </Form.Item>
      <Button type="submit" variant="primary">
        Create
      </Button>
    </Form>
  )
}

function Resettable() {
  const [form] = Form.useForm<{ code: string }>()
  return (
    <Form form={form}>
      <Form.Item
        label="Code"
        name="code"
        rules={[{ pattern: /^[a-z]+$/, message: 'Lowercase letters only' }]}
      >
        <Input />
      </Form.Item>
      <Button onClick={() => form.resetFields()}>Reset</Button>
    </Form>
  )
}

describe('Form', () => {
  it('合并 React 19 callback ref：更换引用和卸载时调用清理函数，不再回调 null', async () => {
    const cleanup = vi.fn()
    const nextCleanup = vi.fn()
    const ref = vi.fn((el: HTMLInputElement | null) => (el ? cleanup : undefined))
    const nextRef = vi.fn((el: HTMLInputElement | null) => (el ? nextCleanup : undefined))
    const field = (inputRef: Ref<HTMLInputElement>) => (
      <Form>
        <Form.Item name="name" label="Name" rules={[{ required: true }]}>
          <input ref={inputRef} />
        </Form.Item>
      </Form>
    )
    const { rerender, unmount } = await render(field(ref))
    expect(ref).toHaveBeenCalledWith(page.getByRole('textbox').element())
    await rerender(field(nextRef))
    expect(cleanup).toHaveBeenCalledOnce()
    expect(ref).not.toHaveBeenCalledWith(null)
    const mountedCleanups = nextCleanup.mock.calls.length
    await unmount()
    expect(nextCleanup).toHaveBeenCalledTimes(mountedCleanups + 1)
    expect(nextRef).not.toHaveBeenCalledWith(null)
  })

  it('合并对象 ref 与传统 callback ref：更换引用和卸载时置空', async () => {
    const ref = createRef<HTMLInputElement>()
    const callback = vi.fn()
    const field = (inputRef: Ref<HTMLInputElement>) => (
      <Form>
        <Form.Item name="name" label="Name" rules={[{ required: true }]}>
          <input ref={inputRef} />
        </Form.Item>
      </Form>
    )
    const { rerender, unmount } = await render(field(ref))
    const input = page.getByRole('textbox').element()
    expect(ref.current).toBe(input)
    await rerender(field(callback))
    expect(ref.current).toBeNull()
    expect(callback).toHaveBeenLastCalledWith(input)
    await unmount()
    expect(callback).toHaveBeenLastCalledWith(null)
  })

  it('输入过程中不校验，失焦时才校验，错误显示在字段下方', async () => {
    await render(<Demo />)
    const code = page.getByLabelText('Code')
    await userEvent.click(code)
    await userEvent.keyboard('AB')
    // 还在输入：不打断
    await new Promise((r) => setTimeout(r, 150))
    expect(errorsOf('Code')).toEqual([])
    await userEvent.tab()
    await expect.poll(() => errorsOf('Code')).toEqual(['Lowercase letters only'])
    const item = code.element().closest('.ant-form-item') as HTMLElement
    const explain = item.querySelector('.ant-form-item-explain') as HTMLElement
    expect(explain.getBoundingClientRect().top).toBeGreaterThan(
      code.element().getBoundingClientRect().bottom - 1,
    )
  })

  it('出错后该字段改为随输入校验：改正时错误立即消失，再改错又立即出现', async () => {
    await render(<Demo />)
    const code = page.getByLabelText('Code')
    await userEvent.click(code)
    await userEvent.keyboard('AB')
    await userEvent.tab()
    await expect.poll(() => errorsOf('Code')).toEqual(['Lowercase letters only'])
    await userEvent.click(code)
    await userEvent.clear(code)
    await userEvent.keyboard('ab')
    await expect.poll(() => errorsOf('Code')).toEqual([])
    expect(focused()).toBe(code.element())
    await userEvent.keyboard('1')
    await expect.poll(() => errorsOf('Code')).toEqual(['Lowercase letters only'])
  })

  it('提交时校验全部字段，并把焦点移到第一个错误字段', async () => {
    const onFinish = vi.fn()
    await render(<Demo onFinish={onFinish} />)
    await userEvent.click(page.getByLabelText('Code'))
    await userEvent.keyboard('ok')
    await userEvent.click(page.getByRole('button', { name: 'Create' }))
    await expect.poll(() => errorsOf('Name')).toEqual(['Enter a name'])
    expect(errorsOf('Owner')).toEqual(['Enter an owner'])
    await expect.poll(focused).toBe(page.getByLabelText('Name').element())
    expect(onFinish).not.toHaveBeenCalled()
  })

  it('全部通过时提交（键盘回车提交）', async () => {
    const onFinish = vi.fn()
    await render(<Demo onFinish={onFinish} />)
    await userEvent.click(page.getByLabelText('Name'))
    await userEvent.keyboard('Atlas')
    await userEvent.click(page.getByLabelText('Owner'))
    await userEvent.keyboard('Lin{Enter}')
    await expect.poll(() => onFinish.mock.calls.length).toBe(1)
    expect(onFinish.mock.calls[0]?.[0]).toMatchObject({ name: 'Atlas', owner: 'Lin' })
  })

  it('输入与校验状态变化期间不重建子控件 ref，且保留子控件自定义 id', async () => {
    const attach = vi.fn()
    const detach = vi.fn()
    const ref = (el: HTMLInputElement | null) => {
      if (el) {
        attach(el)
        return detach
      }
    }
    await render(
      <Form>
        <Form.Item
          label="Code"
          name="code"
          rules={[{ pattern: /^[a-z]+$/, message: 'Lowercase letters only' }]}
        >
          <input id="custom-code" ref={ref} />
        </Form.Item>
      </Form>,
    )
    const input = document.getElementById('custom-code') as HTMLInputElement
    expect(input).not.toBeNull()
    expect(attach).toHaveBeenCalledTimes(1)
    expect(detach).not.toHaveBeenCalled()
    const fieldErrors = () =>
      [
        ...(input.closest('.ant-form-item')?.querySelectorAll('.ant-form-item-explain-error') ??
          []),
      ].map((e) => e.textContent)

    await userEvent.click(input)
    await userEvent.keyboard('AB')
    await userEvent.tab()
    await expect.poll(fieldErrors).toEqual(['Lowercase letters only'])
    await userEvent.click(input)
    await userEvent.clear(input)
    await userEvent.keyboard('ok')
    await expect.poll(fieldErrors).toEqual([])

    expect(attach).toHaveBeenCalledTimes(1)
    expect(detach).not.toHaveBeenCalled()
    expect(input.id).toBe('custom-code')
  })

  it('resetFields 重置已出错字段的校验时机，恢复为先失焦再校验', async () => {
    await render(<Resettable />)
    const code = page.getByLabelText('Code')
    await userEvent.click(code)
    await userEvent.keyboard('AB')
    await userEvent.tab()
    await expect.poll(() => errorsOf('Code')).toEqual(['Lowercase letters only'])

    await userEvent.click(page.getByRole('button', { name: 'Reset' }))
    await expect.poll(() => errorsOf('Code')).toEqual([])

    await userEvent.click(code)
    await userEvent.keyboard('CD')
    await new Promise((r) => setTimeout(r, 150))
    expect(errorsOf('Code')).toEqual([])
    await userEvent.tab()
    await expect.poll(() => errorsOf('Code')).toEqual(['Lowercase letters only'])
  })

  it('Form disabled 同时禁用 Upload、Segmented 与 ColorPicker', async () => {
    const onColorOpenChange = vi.fn()
    await render(
      <Form disabled>
        <Form.Item label="View" name="view">
          <Segmented options={['List', 'Grid']} />
        </Form.Item>
        <Form.Item label="Accent" name="accent">
          <ColorPicker defaultValue="#2d6bf3" onOpenChange={onColorOpenChange} />
        </Form.Item>
        <Form.Item label="Attachment" name="file">
          <Upload defaultFileList={[{ uid: '1', name: 'saved.csv', status: 'done' }]}>
            <Button>Choose files</Button>
          </Upload>
        </Form.Item>
      </Form>,
    )
    const radios = page.getByRole('radio').elements() as HTMLInputElement[]
    expect(radios).toHaveLength(2)
    for (const radio of radios) expect(radio.disabled).toBe(true)

    const colorTrigger = page.getByRole('button', { name: 'Accent' }).element() as HTMLElement
    expect(colorTrigger.getAttribute('aria-disabled')).toBe('true')
    expect(colorTrigger.getAttribute('tabindex')).toBe('-1')
    colorTrigger.click()
    expect(onColorOpenChange).not.toHaveBeenCalled()

    const uploadButton = page
      .getByRole('button', { name: 'Choose files' })
      .element() as HTMLButtonElement
    expect(uploadButton.disabled).toBe(true)
    const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]')
    expect(fileInput?.disabled).toBe(true)
    expect(document.querySelector('button[aria-label="Remove"]')).toBeNull()
  })

  it('Form.Item 通过 FieldLabelContext 为 Slider、ColorPicker、Segmented 提供读屏名称', async () => {
    await render(
      <Form>
        <Form.Item label="Opacity" name="opacity">
          <Slider />
        </Form.Item>
        <Form.Item label="Brand color" name="brand">
          <ColorPicker defaultValue="#2d6bf3" />
        </Form.Item>
        <Form.Item label="Layout" name="layout">
          <Segmented options={['List', 'Grid']} />
        </Form.Item>
      </Form>,
    )
    await expect.element(page.getByRole('slider', { name: 'Opacity' })).toBeInTheDocument()
    await expect.element(page.getByRole('button', { name: 'Brand color' })).toBeInTheDocument()
    await expect.element(page.getByRole('radiogroup', { name: 'Layout' })).toBeInTheDocument()
  })
})

describe('Form 的布局', () => {
  it('默认竖排：标签在字段上方', async () => {
    await render(
      <Form>
        <Form.Item label="Name" name="name">
          <Input />
        </Form.Item>
      </Form>,
    )
    const label = document.querySelector('.ant-form-item-label') as HTMLElement
    const input = document.querySelector('.ant-form-item-control-input') as HTMLElement
    expect(document.querySelector('.ant-form-item-vertical')).not.toBeNull()
    expect(label.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      input.getBoundingClientRect().top,
    )
  })

  it('提示文字下面留出间距，下一个标签不贴着它', async () => {
    await render(
      <Form>
        <Form.Item label="Name" name="name" help="Shown to other members">
          <Input />
        </Form.Item>
        <Form.Item label="Email" name="email">
          <Input />
        </Form.Item>
      </Form>,
    )
    const help = document.querySelector('.ant-form-item-explain') as HTMLElement
    // 提示文字有展开动画：等内容出现并退出 antd 的展开状态，再测最终布局。
    await expect.poll(() => help.getBoundingClientRect().height).toBeGreaterThan(16)
    await expect
      .poll(() =>
        help.closest('.ant-form-item')?.querySelector('[class*="-appear"], [class*="-enter"]'),
      )
      .toBeNull()
    const next = document.querySelectorAll('.ant-form-item')[1] as HTMLElement
    const gap = next.getBoundingClientRect().top - help.getBoundingClientRect().bottom
    const space2 = Number.parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue('--vl-space-2'),
    )
    expect(gap).toBeGreaterThanOrEqual(space2 - 1)
  })
})

function AdvancedForm({ onFinish }: { readonly onFinish: (v: unknown) => void }) {
  const [form] = Form.useForm<{
    code: string
    password: string
    confirm: string
    tags: string[]
  }>()
  return (
    <Form form={form} onFinish={onFinish}>
      <Form.Item
        label="Code"
        name="code"
        normalize={(v) => (typeof v === 'string' ? v.trim().toUpperCase() : v)}
      >
        <Input />
      </Form.Item>
      <Form.Item label="Password" name="password">
        <Input />
      </Form.Item>
      <Form.Item
        label="Confirm"
        name="confirm"
        dependencies={['password']}
        rules={[
          {
            validator: (val) =>
              val === form.getFieldValue('password') ? undefined : 'Passwords must match',
          },
        ]}
      >
        <Input />
      </Form.Item>
      <Form.Item
        label="Tags"
        name="tags"
        rules={[{ type: 'array', min: 1, required: true, message: 'Pick at least one tag' }]}
      >
        <Select
          multiple
          options={[
            { value: 'ui', label: 'UI' },
            { value: 'api', label: 'API' },
          ]}
        />
      </Form.Item>
      <Button type="submit">Save</Button>
    </Form>
  )
}

function InstanceDemo({
  onForm,
}: {
  readonly onForm: (form: FormInstance<{ a: string; b: string }>) => void
}) {
  const [form] = Form.useForm<{ a: string; b: string }>()
  onForm(form)
  return (
    <Form form={form} initialValues={{ a: 'hello', b: '' }}>
      <Form.Item label="Field A" name="a">
        <Input />
      </Form.Item>
      <Form.Item label="Field B" name="b">
        <Input />
      </Form.Item>
    </Form>
  )
}

function InnerWatcher() {
  const name = Form.useWatch<string | undefined>('name')
  return <span data-testid="inner-watch">{name ?? ''}</span>
}

function WatchDemo() {
  const [form] = Form.useForm<{ name: string }>()
  const name = Form.useWatch<string | undefined>('name', form)
  return (
    <>
      <span data-testid="outer-watch">{name ?? ''}</span>
      <Form form={form} initialValues={{ name: 'Atlas' }}>
        <Form.Item label="Project" name="name">
          <Input />
        </Form.Item>
        <InnerWatcher />
      </Form>
    </>
  )
}

function ListDemo({ onFinish }: { readonly onFinish: (v: unknown) => void }) {
  return (
    <Form initialValues={{ items: [{ title: 'Alpha' }, { title: 'Beta' }] }} onFinish={onFinish}>
      <Form.List
        name="items"
        rules={[
          {
            validator: (val) =>
              Array.isArray(val) && val.length >= 1 ? undefined : 'Add at least one item',
          },
        ]}
      >
        {(fields, { add, remove, move }, { errors }) => (
          <div>
            {fields.map((field, index) => (
              <div key={field.key} data-testid={`row-${index}`}>
                <Form.Item
                  label={`Item ${index}`}
                  name={[field.name, 'title']}
                  rules={[{ required: true, message: 'Required' }]}
                >
                  <Input />
                </Form.Item>
                <Button onClick={() => remove(field.name)}>Remove {index}</Button>
              </div>
            ))}
            <Button onClick={() => add({ title: 'Gamma' })}>Add</Button>
            <Button onClick={() => move(0, 1)}>Swap</Button>
            {errors.length > 0 && <div data-testid="list-error">{errors}</div>}
          </div>
        )}
      </Form.List>
      <Button type="submit">Submit</Button>
    </Form>
  )
}

describe('Form 进阶能力：dependencies / normalize / array 校验 / 实例方法 / useWatch / List', () => {
  it('Form.Item 支持 normalize、dependencies 与 type="array" 规则', async () => {
    const onFinish = vi.fn()
    await render(<AdvancedForm onFinish={onFinish} />)
    await userEvent.click(page.getByLabelText('Code'))
    await userEvent.keyboard(' ab ')
    await userEvent.click(page.getByLabelText('Password'))
    await userEvent.keyboard('secret')
    await userEvent.click(page.getByLabelText('Confirm'))
    await userEvent.keyboard('secret')
    await userEvent.tab()
    expect(errorsOf('Confirm')).toEqual([])

    // 修改 password 触发 confirm 重新校验
    await userEvent.click(page.getByLabelText('Password'))
    await userEvent.keyboard('2')
    await expect.poll(() => errorsOf('Confirm')).toEqual(['Passwords must match'])

    // 提交时 tags 为空触发 array 规则
    await userEvent.click(page.getByRole('button', { name: 'Save' }))
    await expect.poll(() => errorsOf('Tags')).toEqual(['Pick at least one tag'])

    // 修正 confirm 并选择 tag 后提交，验证 normalize 生效
    await userEvent.click(page.getByLabelText('Confirm'))
    await userEvent.keyboard('2')
    await expect.poll(() => errorsOf('Confirm')).toEqual([])
    await userEvent.click(page.getByRole('combobox', { name: 'Tags' }))
    await userEvent.click(page.getByRole('option', { name: 'UI' }))
    await userEvent.keyboard('{Escape}')
    await userEvent.click(page.getByRole('button', { name: 'Save' }))
    await expect.poll(() => onFinish.mock.calls.length).toBe(1)
    expect(onFinish.mock.calls[0]?.[0]).toEqual({
      code: 'AB',
      password: 'secret2',
      confirm: 'secret2',
      tags: ['ui'],
    })
  })

  it('FormInstance 支持 isFieldTouched、isFieldsTouched、getFieldsError 与 setFields', async () => {
    let api: FormInstance<{ a: string; b: string }> | null = null
    await render(
      <InstanceDemo
        onForm={(f) => {
          api = f
        }}
      />,
    )
    const form = api as unknown as FormInstance<{ a: string; b: string }>
    expect(form.isFieldsTouched()).toBe(false)
    expect(form.isFieldsTouched(undefined, true)).toBe(false)
    expect(form.isFieldTouched('a')).toBe(false)

    await userEvent.click(page.getByLabelText('Field A'))
    await userEvent.keyboard('!')
    expect(form.isFieldTouched('a')).toBe(true)
    expect(form.isFieldTouched('b')).toBe(false)
    expect(form.isFieldsTouched()).toBe(true)
    expect(form.isFieldsTouched(undefined, true)).toBe(false)
    expect(form.isFieldsTouched(['a'], true)).toBe(true)
    expect(form.isFieldsTouched(['a', 'b'], true)).toBe(false)

    // setFields 写入服务端错误时不覆盖已有值
    form.setFields([{ name: 'a', errors: ['Already taken'] }])
    await expect.poll(() => errorsOf('Field A')).toEqual(['Already taken'])
    expect(form.getFieldValue('a')).toBe('hello!')
    expect(form.getFieldsError(['a'])).toEqual([{ name: ['a'], errors: ['Already taken'] }])
  })

  it('Form.useWatch 响应字段变化（支持传 form 或从上下文读取）', async () => {
    await render(<WatchDemo />)
    await expect.poll(() => page.getByTestId('outer-watch').element().textContent).toBe('Atlas')
    await expect.poll(() => page.getByTestId('inner-watch').element().textContent).toBe('Atlas')
    await userEvent.click(page.getByLabelText('Project'))
    await userEvent.keyboard(' V3')
    await expect.poll(() => page.getByTestId('outer-watch').element().textContent).toBe('Atlas V3')
    await expect.poll(() => page.getByTestId('inner-watch').element().textContent).toBe('Atlas V3')
  })

  it('Form.List 支持 add / remove / move、列表级校验与子项校验', async () => {
    const onFinish = vi.fn()
    await render(<ListDemo onFinish={onFinish} />)
    await userEvent.click(page.getByRole('button', { name: 'Add' }))
    expect(document.querySelectorAll('[data-testid^="row-"]')).toHaveLength(3)
    await userEvent.click(page.getByRole('button', { name: 'Swap' }))
    await userEvent.click(page.getByRole('button', { name: 'Remove 2' }))
    await userEvent.click(page.getByRole('button', { name: 'Submit' }))
    await expect.poll(() => onFinish.mock.calls.length).toBe(1)
    expect(onFinish.mock.calls[0]?.[0]).toEqual({
      items: [{ title: 'Beta' }, { title: 'Alpha' }],
    })

    // 全部删除后提交触发列表级校验错误
    await userEvent.click(page.getByRole('button', { name: 'Remove 0' }))
    await userEvent.click(page.getByRole('button', { name: 'Remove 0' }))
    await userEvent.click(page.getByRole('button', { name: 'Submit' }))
    await expect
      .poll(() => page.getByTestId('list-error').element().textContent)
      .toBe('Add at least one item')
  })
})
