import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { enableAutoUnmount, mount } from '@vue/test-utils'

import { getWeeksInYear, startOfWeek, yearWeekToDate } from '@vexip-ui/utils'
import { DatePicker } from '..'
import DateControl from '../date-control.vue'
import DatePanel from '../date-panel.vue'
import CalendarCell from '../../calendar/calendar-cell.vue'

enableAutoUnmount(afterEach)

describe('DatePicker week', () => {
  it.each([0, 1, 6])('round trips New Year and weekStart=%i', async weekStart => {
    const selected = new Date(2026, 0, 1)
    const wrapper = mount(DatePicker, {
      props: { type: 'week', visible: true, weekStart, today: selected },
    })
    const expected = startOfWeek(selected, weekStart)
    const panel = wrapper.findComponent(DatePanel)

    await wrapper
      .findAllComponents(CalendarCell)
      .find(cell => +cell.props('date') === +selected)!
      .find('[role="button"]')
      .trigger('click')
    expect(wrapper.vm.startState.getDate()).toEqual(expected)
    expect(wrapper.vm.startState.dateValue).toMatchObject({ year: 2026, week: 1 })
    expect(
      wrapper.findAllComponents(CalendarCell).filter(cell => cell.props('selected')),
    ).toHaveLength(7)
    panel.vm.$emit('confirm')
    await nextTick()
    expect(wrapper.emitted('update:value')?.[0]).toEqual([+expected])

    await wrapper.setProps({ value: +expected, visible: true })
    expect(wrapper.vm.startState.dateValue).toMatchObject({ year: 2026, week: 1 })
    panel.vm.refreshCalendar('start')
    await nextTick()
    expect(panel.vm.calendarYear).toBe(expected.getFullYear())
    expect(panel.vm.calendarMonth).toBe(expected.getMonth() + 1)

    panel.vm.$emit('change', new Date(2026, 0, 2))
    panel.vm.$emit('confirm')
    await nextTick()
    expect(wrapper.emitted('update:value')).toHaveLength(1)
  })

  it.each(['year', 'month', 'week', 'date'] as const)(
    'sorts and previews %s ranges',
    async type => {
      const wrapper = mount(DatePicker, {
        props: { type, range: true, visible: true, noAction: true },
      })
      const panel = wrapper.findComponent(DatePanel)
      const later = new Date(2026, 2, 18)
      const earlier = new Date(2025, 11, 10)

      panel.vm.$emit('change', later)
      panel.vm.$emit('hover', earlier)
      await nextTick()
      expect(+wrapper.vm.startState.getDate()).toBeLessThan(+wrapper.vm.endState.getDate())
      expect(wrapper.vm.startError).toBe(false)
      panel.vm.$emit('change', earlier)
      await nextTick()
      const values = wrapper.emitted('update:value')?.[0][0] as number[]
      expect(values).toHaveLength(2)
      expect(values[0]).toBeLessThan(values[1])

      if (type === 'week') {
        expect(values).toEqual([+startOfWeek(earlier), +startOfWeek(later)])
      }
    },
  )

  it('resets unfinished range selection on cancel', async () => {
    const wrapper = mount(DatePicker, {
      props: { type: 'week', range: true, visible: true, noAction: true },
    })
    const panel = wrapper.findComponent(DatePanel)
    panel.vm.$emit('change', new Date(2026, 0, 1))
    panel.vm.$emit('cancel')
    await nextTick()
    await wrapper.trigger('click')
    panel.vm.$emit('change', new Date(2026, 2, 1))
    await nextTick()
    expect(wrapper.emitted('update:value')).toBeUndefined()
  })

  it.each([false, true])('edits the week after clicking its label (range=%s)', async range => {
    const start = yearWeekToDate(2026, 2)
    const wrapper = mount(DatePicker, {
      props: { type: 'week', range, value: range ? [start, yearWeekToDate(2026, 4)] : start },
    })
    const input = wrapper.findAll('.vxp-date-picker__input')[range ? 1 : 0]
    await input.find('.vxp-date-picker__label').trigger('click')
    expect(wrapper.vm.currentState).toBe(range ? 'end' : 'start')
    expect(input.findAll('[role="spinbutton"]')[1].classes()).toContain(
      'vxp-date-picker__unit--focused',
    )
    await input.trigger('keydown', { key: 'ArrowDown' })
    expect(wrapper.vm.startState.dateValue.week).toBe(range ? 2 : 3)
    if (range) expect(wrapper.vm.endState.dateValue.week).toBe(5)
  })

  it.each(['w yMd', 'yyyy/W/MM/dd'])('ignores week tokens in the date format %s', format => {
    const wrapper = mount(DatePicker, {
      props: { type: 'date', format, value: new Date(2026, 0, 1) },
    })
    const units = wrapper.findAll<HTMLElement>('[role="spinbutton"]')
    expect(units.map(unit => unit.element.style.order)).toEqual(['-4', '-2', '0'])
  })

  it('defaults to date unit order', () => {
    const enabled = {
      year: true,
      month: true,
      date: true,
      week: false,
      hour: false,
      minute: false,
      second: false,
    }
    const wrapper = mount(DateControl, { props: { enabled, focused: true } })
    expect(wrapper.findAll<HTMLElement>('[role="spinbutton"]')[2].element.style.order).toBe('0')
  })

  it('keeps week panel values stable on hover', async () => {
    const wrapper = mount(DatePicker, {
      props: { type: 'week', clearable: true, value: new Date(2026, 0, 1) },
    })
    await nextTick()
    const { panelValue, panelActivated } = wrapper.vm.startState
    await wrapper.find('.vxp-date-picker__selector').trigger('mouseenter')
    expect(wrapper.vm.isHover).toBe(true)
    expect(wrapper.vm.startState.panelValue).toBe(panelValue)
    expect(wrapper.vm.startState.panelActivated).toBe(panelActivated)
  })

  it('handles rapid keys synchronously and rolls weeks across years', async () => {
    const wrapper = mount(DatePicker, {
      props: {
        type: 'week',
        visible: true,
        value: new Date(2026, 0, 1),
        locale: { ariaLabel: { week: '周' } },
      },
    })
    const week = wrapper.findAll('.vxp-date-picker__unit')[1]
    await week.trigger('click')
    const input = wrapper.find('.vxp-date-picker__input')
    const dispatchKey = (key: string) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
      input.element.dispatchEvent(event)
      expect(event.defaultPrevented).toBe(true)
    }
    dispatchKey('ArrowUp')
    expect(wrapper.vm.startState.dateValue).toMatchObject({
      year: 2025,
      week: getWeeksInYear(2025),
    })
    dispatchKey('ArrowDown')
    expect(wrapper.vm.startState.dateValue).toMatchObject({ year: 2026, week: 1 })
    dispatchKey('ArrowDown')
    dispatchKey('ArrowDown')
    expect(wrapper.vm.startState.dateValue.week).toBe(3)
    dispatchKey('1')
    expect(wrapper.vm.startState.dateValue.week).toBe(31)
    await week.trigger('click')
    dispatchKey('1')
    dispatchKey('2')
    expect(wrapper.vm.startState.dateValue.week).toBe(12)
    await nextTick()
    expect(week.attributes('aria-label')).toBe('周')
    expect(week.attributes('aria-valuemax')).toBe(String(getWeeksInYear(2026)))
    expect(wrapper.find('.vxp-date-picker__label').text()).toBe('周')
    await wrapper.setProps({ labels: { week: '' } })
    expect(wrapper.find('.vxp-date-picker__label').exists()).toBe(false)
  })

  it.each([
    { year: 1970, week: 53, ctrlKey: false, key: 'ArrowUp' },
    { year: 1970, week: 1, ctrlKey: true, key: 'ArrowUp' },
    { year: 9999, week: 52, ctrlKey: true, key: 'ArrowDown' },
  ])('clamps the year before validating $year-W$week', async ({ year, week, ctrlKey, key }) => {
    const wrapper = mount(DatePicker, {
      props: { type: 'week', weekStart: 5, value: yearWeekToDate(year, week, 5) },
    })
    await wrapper.findAll('[role="spinbutton"]')[ctrlKey ? 1 : 0].trigger('click')
    await wrapper.find('.vxp-date-picker__input').trigger('keydown', { key, ctrlKey })
    expect(wrapper.vm.startState.dateValue).toMatchObject({ year, week })
  })

  it('clamps week 53 when changing to a 52-week year', async () => {
    const wrapper = mount(DatePicker, {
      props: { type: 'week', visible: true, value: yearWeekToDate(2028, 53) },
    })
    await wrapper.find('.vxp-date-picker__unit').trigger('click')
    await wrapper.find('.vxp-date-picker__input').trigger('keydown', { key: 'ArrowDown' })
    expect(wrapper.vm.startState.dateValue).toMatchObject({ year: 2029, week: 52 })
  })

  it('recomputes week fields and the panel when type or weekStart changes', async () => {
    const value = new Date(2026, 0, 4)
    const wrapper = mount(DatePicker, { props: { type: 'month', visible: true, value } })
    await wrapper.setProps({ type: 'week', weekStart: 1 })
    expect(wrapper.vm.startState.getDate()).toEqual(new Date(2025, 11, 29))
    expect(wrapper.vm.startState.dateValue).toMatchObject({ year: 2026, week: 1 })
    expect(wrapper.find('.vxp-date-picker__calendar').exists()).toBe(true)
    await wrapper.setProps({ weekStart: 0 })
    expect(wrapper.vm.startState.getDate()).toEqual(value)
    expect(wrapper.vm.startState.dateValue).toMatchObject({ year: 2026, week: 2 })
  })

  it('preserves an uncontrolled selection when weekStart changes', async () => {
    const wrapper = mount(DatePicker, { props: { type: 'week', visible: true, noAction: true } })
    wrapper.findComponent(DatePanel).vm.$emit('change', new Date(2026, 0, 7))
    await nextTick()
    await wrapper.setProps({ weekStart: 1 })
    expect(wrapper.vm.startState.getDate()).toEqual(new Date(2025, 11, 29))
    expect(wrapper.vm.startState.activated.week).toBe(true)
  })

  it('disables an entire week when any day is disabled and expands min/max to weeks', async () => {
    const disabledDate = vi.fn((date: Date) => date.getDay() === 3)
    const wrapper = mount(DatePicker, {
      props: { type: 'week', visible: true, weekStart: 1, disabledDate },
    })
    const panel = wrapper.findComponent(DatePanel)
    expect(panel.props('min')).toBeNull()
    expect(panel.props('max')).toBeNull()
    for (let day = 5; day <= 11; ++day) {
      expect(panel.props('disabledDate')(new Date(2026, 0, day))).toBe(true)
    }
    const cells = wrapper.findAllComponents(CalendarCell).slice(0, 7)
    expect(cells.every(cell => cell.props('disabled'))).toBe(true)
    await cells[1].find('[role="button"]').trigger('click')
    expect(wrapper.vm.startState.activated.week).toBe(false)
    expect(wrapper.emitted('update:value')).toBeUndefined()
    const bounded = mount(DatePicker, {
      props: {
        type: 'week',
        visible: true,
        weekStart: 1,
        min: new Date(2026, 0, 7),
        max: new Date(2026, 0, 8),
      },
    }).findComponent(DatePanel)
    expect(bounded.props('disabledDate')(new Date(2026, 0, 5))).toBe(false)
    expect(bounded.props('disabledDate')(new Date(2026, 0, 11))).toBe(false)
    expect(bounded.props('disabledDate')(new Date(2026, 0, 4))).toBe(true)
    expect(bounded.props('disabledDate')(new Date(2026, 0, 12))).toBe(true)
  })

  it('checks the last partial week without scanning each day of a disabled month', async () => {
    // 仅开放 3 月 30 日至 4 月 5 日这一周，其他周均禁用周日。
    const enabledSunday = new Date(2026, 3, 5)
    const disabledDate = vi.fn((date: Date) => date.getDay() === 0 && +date !== +enabledSunday)
    const wrapper = mount(DatePicker, {
      props: {
        type: 'week',
        visible: true,
        weekStart: 1,
        today: new Date(2026, 2, 1),
        disabledDate,
      },
    })
    await wrapper.find('.vxp-date-picker__month').trigger('click')
    const months = wrapper.findAll('.vxp-date-picker__month-item')
    expect(months[2].classes()).not.toContain('vxp-date-picker__month-item--disabled')
    expect(months[4].classes()).toContain('vxp-date-picker__month-item--disabled')
    disabledDate.mockClear()
    await months[4].trigger('click')
    expect(disabledDate.mock.calls.length).toBeLessThanOrEqual(6 * 7)
  })

  it.each([false, true])('reports panelDate inRange on selected weeks (range=%s)', range => {
    const start = new Date(2026, 2, 2)
    const wrapper = mount(DatePicker, {
      props: {
        type: 'week',
        visible: true,
        weekStart: 1,
        range,
        today: start,
        value: range ? [start, new Date(2026, 2, 16)] : start,
      },
      slots: {
        panelDate: ({ selected, inRange }) => selected && <span data-range={String(inRange)} />,
      },
    })
    const selected = wrapper.findAll('[data-range]')
    expect(selected).toHaveLength(range ? 14 : 7)
    expect(selected.every(cell => cell.attributes('data-range') === String(range))).toBe(true)
  })

  it('edits a padded week and follows the displayed order across a range', async () => {
    const end = new Date(2026, 5, 7)
    const wrapper = mount(DatePicker, {
      props: {
        type: 'week',
        visible: true,
        range: true,
        format: 'wy',
        value: [new Date(2026, 3, 22), end],
      },
    })
    const [startInput, endInput] = wrapper.findAll('.vxp-date-picker__input')
    const [year, week] = startInput.findAll('[role="spinbutton"]')
    await week.trigger('click')
    await startInput.trigger('keydown', { key: 'Tab' })
    expect(year.classes()).toContain('vxp-date-picker__unit--focused')
    await startInput.trigger('keydown', { key: 'Tab' })
    expect(endInput.findAll('[role="spinbutton"]')[1].classes()).toContain(
      'vxp-date-picker__unit--focused',
    )
    await week.trigger('click')
    for (const key of ['0', '2', 'Enter']) await startInput.trigger('keydown', { key })
    expect(wrapper.emitted('update:value')).toEqual([[[+new Date(2026, 0, 4), +end]]])
  })

  it('keeps the month highlight in the calendar year of the selected week', async () => {
    const wrapper = mount(DatePicker, {
      props: { type: 'week', visible: true, value: '2026-01-01' },
    })
    await wrapper.find('.vxp-date-picker__month').trigger('click')
    expect(wrapper.findAll('.vxp-date-picker__month-item')[11].classes()).toContain(
      'vxp-date-picker__month-item--selected',
    )
    await wrapper.setProps({ value: '2026-01-04' })
    expect(wrapper.findAll('[role="spinbutton"]')[1].text()).toBe('02')
  })

  it('rejects an invalid week on Enter just as the confirm button does', async () => {
    const wrapper = mount(DatePicker, {
      props: {
        type: 'week',
        visible: true,
        today: new Date(2026, 0, 7),
        disabledDate: (date: Date) => date.getDay() === 3,
      },
    })
    await wrapper.trigger('click')
    await wrapper.findAll('[role="spinbutton"]')[1].trigger('click')
    const input = wrapper.find('.vxp-date-picker__input')
    await input.trigger('keydown', { key: 'ArrowDown' })
    expect(wrapper.find('.vxp-date-picker__action').findAll('button')[1].element.disabled).toBe(
      true,
    )
    await input.trigger('keydown', { key: 'Enter' })
    expect(wrapper.emitted('update:value')).toBeUndefined()
  })

  it('treats timestamp zero as a week boundary and a selected value', () => {
    const wrapper = mount(DatePicker, { props: { type: 'week', visible: true, value: 0, max: 0 } })
    expect(wrapper.findAll('[role="spinbutton"]')).toHaveLength(2)
    const disabled = wrapper.findComponent(DatePanel).props('disabledDate')
    expect(disabled(new Date(0))).toBe(false)
    expect(disabled(new Date(1970, 0, 11))).toBe(true)
  })

  it('checks local midnight on each day after a midnight clock change', async ({
    onTestFinished,
  }) => {
    vi.stubEnv('TZ', 'America/Santiago')
    onTestFinished(() => {
      vi.unstubAllEnvs()
    })
    const monday = new Date(2024, 8, 9)
    const wrapper = mount(DatePicker, {
      props: {
        type: 'week',
        visible: true,
        today: monday,
        noAction: true,
        disabledDate: (date: Date) => +date === +monday,
      },
    })
    const cell = wrapper
      .findAllComponents(CalendarCell)
      .find(cell => +cell.props('date') === +monday)!
    expect(cell.props('disabled')).toBe(true)
    await cell.find('[role="button"]').trigger('click')
    expect(wrapper.emitted('update:value')).toBeUndefined()
  })
})
