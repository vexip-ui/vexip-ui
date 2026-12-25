import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'

import { Calendar } from '..'
import { CalendarPanel } from '../../calendar-panel'
import CalendarCell from '../calendar-cell.vue'

const NOW = Date.now()

describe('Calendar', () => {
  it('render', () => {
    const wrapper = mount(Calendar)

    expect(wrapper.classes()).toContain('vxp-calendar-vars')
  })

  it('set value', () => {
    const wrapper = mount(() => <Calendar value={NOW}></Calendar>)

    expect(wrapper.find('.vxp-calendar__date--selected').exists()).toBe(true)
  })

  it('disable date', () => {
    const todayDate = new Date().getDate()
    const disabledDate = (date: Date) => date.getDate() === todayDate
    const wrapper = mount(() => <Calendar disabled-date={disabledDate}></Calendar>)

    expect(wrapper.find('.vxp-calendar__date--disabled').exists()).toBe(true)
  })

  it('select', () => {
    const onSelect = vi.fn()
    const wrapper = mount(() => <Calendar onSelect={onSelect}></Calendar>)

    wrapper.find('.vxp-calendar__date').trigger('click')

    expect(onSelect).toHaveBeenCalled()
  })
})

describe('CalendarPanel', () => {
  const start = new Date(2024, 0, 10)
  const weekProps = { year: 2024, month: 1, weekStart: 1, selectRow: true }

  it('selects a single week without marking a range', () => {
    const props = { ...weekProps, range: false, value: start }
    const wrapper = mount(CalendarPanel, { props })
    const selected = wrapper.findAllComponents(CalendarCell).filter(cell => cell.props('selected'))

    expect(selected.map(cell => cell.props('date').getDate())).toEqual([8, 9, 10, 11, 12, 13, 14])
    expect(wrapper.find('.vxp-calendar__index--in-range').exists()).toBe(false)

    const item = vi.fn()
    mount(CalendarPanel, { props, slots: { item } })
    expect(item).toHaveBeenCalledWith(expect.objectContaining({ selected: true, inRange: false }))
  })

  it('includes whole weeks in selected and hovered ranges', async () => {
    const end = new Date(2024, 0, 24)
    const wrapper = mount(CalendarPanel, {
      props: { ...weekProps, range: true, value: [start, end] },
    })
    const cells = wrapper.findAllComponents(CalendarCell)
    const rangeDates = () =>
      cells.filter(cell => cell.props('inRange')).map(cell => cell.props('date'))
    const expected = Array.from({ length: 21 }, (_, i) => new Date(2024, 0, 8 + i))

    expect(rangeDates()).toEqual(expected)

    await wrapper.setProps({ value: [start] })
    expect(rangeDates()).toEqual([])
    await cells.find(cell => +cell.props('date') === +end)!.trigger('mouseenter')
    expect(rangeDates()).toEqual(expected)
  })

  it('respects zero in reversed bounds', ({ onTestFinished }) => {
    vi.stubEnv('TZ', 'UTC')
    onTestFinished(() => {
      vi.unstubAllEnvs()
    })
    const wrapper = mount(CalendarPanel, {
      props: { year: 1970, month: 1, min: 0, max: -86400000 },
    })

    expect(wrapper.vm.isDisabled(new Date(0))).toBe(false)
    expect(wrapper.vm.isDisabled(new Date(Date.UTC(1970, 0, 2)))).toBe(false)
  })
})
