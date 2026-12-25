<script setup lang="ts">
import { Icon } from '@/components/icon'
import { Popper } from '@/components/popper'
import { Renderer } from '@/components/renderer'
import { useFieldStore } from '@/components/form'

import { computed, nextTick, reactive, ref, toRef, watch } from 'vue'

import DateControl from './date-control.vue'
import DatePanel from './date-panel.vue'
import {
  createIconProp,
  createSizeProp,
  createStateProp,
  emitEvent,
  makeSentence,
  useIcons,
  useLocale,
  useNameHelper,
  useProps,
  useWordSpace,
} from '@vexip-ui/config'
import {
  placementWhileList,
  useClickOutside,
  useHover,
  usePopper,
  useSetTimeout,
} from '@vexip-ui/hooks'
import {
  boundRange,
  differenceDays,
  doubleDigits,
  format,
  getTime,
  getWeekOfYear,
  getWeekYear,
  getWeeksInYear,
  isLeapYear,
  isObject,
  mergeObjects,
  startOfMonth,
  startOfWeek,
  toAttrValue,
  toDate,
  toFalse,
  yearWeekToDate,
} from '@vexip-ui/utils'
import { datePickerProps } from './props'
import { useColumn, useTimeBound } from './helper'
import { datePickerTypes, invalidDate } from './symbol'

import type { PopperExposed } from '@/components/popper'
import type { Dateable } from '@vexip-ui/utils'
import type {
  DatePickerChangeEvent,
  DatePickerFormatFn,
  DatePickerSlots,
  DateTimeType,
  DateUnitType,
  TimeType,
} from './symbol'

defineOptions({ name: 'DatePicker' })

const {
  idFor,
  labelId,
  state,
  disabled,
  loading,
  size,
  validateField,
  clearField,
  getFieldValue,
  setFieldValue,
} = useFieldStore<Dateable | Dateable[]>(() => reference.value?.focus())

const nh = useNameHelper('date-picker')

const _props = defineProps(datePickerProps)
const props = useProps('datePicker', _props, {
  size: createSizeProp(size),
  state: createStateProp(state),
  locale: null,
  type: {
    default: 'date',
    validator: value => datePickerTypes.includes(value),
  },
  visible: false,
  placement: {
    default: 'bottom-start',
    validator: value => placementWhileList.includes(value),
  },
  transfer: false,
  value: {
    default: () => getFieldValue(),
    static: true,
  },
  format: 'yMd Hms',
  valueFormat: null,
  filler: {
    default: '-',
    validator: value => value.length === 1,
  },
  clearable: false,
  noAction: false,
  labels: () => ({}),
  dateSeparator: null,
  timeSeparator: ':',
  shortcuts: () => [],
  disabledDate: {
    default: toFalse,
    isFunc: true,
  },
  steps: () => [1, 1, 1],
  ctrlSteps: () => [5, 5, 5],
  prefix: createIconProp(),
  prefixColor: '',
  suffix: createIconProp(),
  suffixColor: '',
  noSuffix: false,
  disabled: () => disabled.value,
  transitionName: () => nh.ns('drop'),
  confirmText: null,
  cancelText: null,
  today: {
    default: () => new Date(),
    validator: value => !Number.isNaN(new Date(value)),
  },
  range: null,
  loading: () => loading.value,
  loadingIcon: createIconProp(),
  loadingLock: false,
  loadingEffect: null,
  min: null,
  max: null,
  outsideClose: true,
  outsideCancel: false,
  placeholder: null,
  unitReadonly: false,
  weekStart: null,
  popperAlive: null,
  shortcutsPlacement: 'left',
  slots: () => ({}),
})

const emit = defineEmits(['update:value', 'update:formatted-value', 'update:visible'])

const slots = defineSlots<DatePickerSlots>()

const calendarLocale = useLocale('calendar')
const datePickerLocale = useLocale('datePicker')
const icons = useIcons()
const wordSpace = useWordSpace()

const placement = toRef(props, 'placement')
const transfer = toRef(props, 'transfer')
const currentVisible = ref(props.visible)
const focused = ref(false)
const startState = createDateState()
const endState = createDateState()
const currentState = ref<'start' | 'end'>('start')
const lastValue = ref('')
const firstSelected = ref<number | undefined>()
const hoveredDate = ref(new Date())
const staticWheel = ref(false)
const dateUnitOrder = ref<DateUnitType[]>([])
let weekPrefix: number | null = null

const { timer } = useSetTimeout()

const wrapper = useClickOutside(handleClickOutside)
const popper = ref<PopperExposed>()
const { reference, transferTo, updatePopper } = usePopper({
  placement,
  transfer,
  wrapper,
  popper: computed(() => popper.value?.wrapper),
  isDrop: true,
})
const { isHover } = useHover(reference)

const startInput = ref<InstanceType<typeof DateControl>>()
const endInput = ref<InstanceType<typeof DateControl>>()
const datePanel = ref<InstanceType<typeof DatePanel>>()

const mergedLocale = computed(() => {
  const locale = mergeObjects(calendarLocale.value, datePickerLocale.value, true)

  return isObject(props.locale) ? mergeObjects(locale, props.locale) : locale
})
const calendarProps = useProps(
  'calendarBase',
  {
    get weekStart() {
      return props.weekStart
    },
  },
  { weekStart: 0 },
)
const weekStart = computed(() => {
  const value = calendarProps.weekStart

  return Number.isInteger(value) ? ((value % 7) + 7) % 7 : 0
})
const startPlaceholder = computed(() => {
  if (props.placeholder) {
    return Array.isArray(props.placeholder) ? props.placeholder[0] : props.placeholder
  }

  const { select, start, [props.type]: type } = mergedLocale.value.placeholder

  return makeSentence(props.range ? `${start} ${type}` : `${select} ${type}`, wordSpace.value)
})
const endPlaceholder = computed(() => {
  if (props.placeholder) {
    return Array.isArray(props.placeholder)
      ? props.placeholder[1] || props.placeholder[0]
      : props.placeholder
  }

  const { end, [props.type]: type } = mergedLocale.value.placeholder

  return makeSentence(`${end} ${type}`, wordSpace.value)
})
const className = computed(() => {
  return [
    nh.b(),
    nh.ns('input-vars'),
    nh.bs('vars'),
    nh.bm(props.type),
    {
      [nh.bm('inherit')]: props.inherit,
      [nh.bm('disabled')]: props.disabled,
      [nh.bm(props.size)]: props.size !== 'default',
      [nh.bm('no-hour')]: !startState.enabled.hour,
      [nh.bm('no-minute')]: !startState.enabled.minute,
      [nh.bm('no-second')]: !startState.enabled.second,
      [nh.bm('visible')]: currentVisible.value,
      [nh.bm(props.state)]: props.state !== 'default',
      [nh.bm('is-range')]: props.range,
    },
  ]
})
const readonly = computed(() => props.loading && props.loadingLock)
const selectorClass = computed(() => {
  const baseCls = nh.be('selector')

  return {
    [baseCls]: true,
    [`${baseCls}--disabled`]: props.disabled,
    [`${baseCls}--readonly`]: readonly.value,
    [`${baseCls}--loading`]: props.loading,
    [`${baseCls}--${props.size}`]: props.size !== 'default',
    [`${baseCls}--focused`]: focused.value,
    [`${baseCls}--${props.state}`]: props.state !== 'default',
  }
})
const hasPrefix = computed(() => {
  return !!(slots.prefix || props.prefix)
})
const currentValue = computed(() => {
  const values = [startState, endState].map(state => {
    const realDate = state.getDate()
    const year = realDate.getFullYear()
    const month = realDate.getMonth() + 1
    const date = realDate.getDate()
    const hour = realDate.getHours()
    const minute = realDate.getMinutes()
    const second = realDate.getSeconds()

    return `${year.toString().padStart(4, '0')}-${doubleDigits(month)}-${doubleDigits(
      date,
    )} ${doubleDigits(hour)}:${doubleDigits(minute)}:${doubleDigits(second)}`
  })

  return props.range ? values : values[0]
})
const hoveredLarge = computed(() => {
  return (
    firstSelected.value !== undefined &&
    firstSelected.value < +normalizePanelDate(hoveredDate.value)
  )
})
const showClear = computed(() => {
  return !props.disabled && !readonly.value && props.clearable && isHover.value && !!lastValue.value
})
const min = computed(() => {
  if (props.min != null) {
    let date = rawValueToDate(props.min, invalidDate)

    if (Number.isNaN(+date)) return -Infinity

    // 日期面板按天判断边界，datetime 的时分秒由时间滚轮约束。
    date.setHours(0, 0, 0, 0)

    if (props.type !== 'datetime') {
      if (props.type === 'year') {
        date.setMonth(0)
        date.setDate(1)
      } else if (props.type === 'month') {
        date = startOfMonth(date)
      } else if (props.type === 'week') {
        date = startOfWeek(date, weekStart.value)
      }
    }

    return date.getTime()
  }

  return -Infinity
})
const max = computed(() => {
  if (props.max != null) {
    let date = rawValueToDate(props.max, invalidDate)

    if (Number.isNaN(+date)) return Infinity

    if (props.type !== 'datetime') {
      date.setHours(23, 59, 59, 999)

      if (props.type === 'year') {
        date.setMonth(11)
        date.setDate(31)
      } else if (props.type === 'month') {
        date = startOfMonth(date)
        date.setMonth(date.getMonth() + 1, 0)
      } else if (props.type === 'week') {
        date = startOfWeek(date, weekStart.value)
        date.setDate(date.getDate() + 6)
      }
    }

    date.setHours(23, 59, 59, 999)

    return date.getTime()
  }

  return Infinity
})
const reversed = computed(() => {
  if (Number.isNaN(min.value) || Number.isNaN(max.value)) {
    return false
  }

  return min.value > max.value
})
function timeBoundOnDate(bound: Dateable | null | undefined, date: Date) {
  return props.type === 'datetime' && bound != null && differenceDays(bound, date) === 0
    ? getTime(bound)
    : ''
}

const startReversed = computed(() => {
  if (!props.range) return false

  if (props.type === 'week') return +startState.getDate() > +endState.getDate()

  const startValue = startState.dateValue
  const endValue = endState.dateValue

  let types: DateTimeType[]

  if (props.type === 'year') {
    types = ['year']
  } else if (props.type === 'month') {
    types = ['year', 'month']
  } else if (props.type === 'date') {
    types = ['year', 'month', 'date']
  } else {
    types = ['year', 'month', 'date', 'hour', 'minute', 'second']
  }

  for (const type of types) {
    if (startValue[type] < endValue[type]) return false
    if (startValue[type] > endValue[type]) return true
  }

  return false
})
const dateSeparator = computed(() => props.dateSeparator ?? (props.type === 'week' ? '-' : '/'))

const startTimeBound = useTimeBound(
  computed(() => timeBoundOnDate(props.min, startState.getDate())),
  computed(() => timeBoundOnDate(props.max, startState.getDate())),
)
const endTimeBound = useTimeBound(
  computed(() => timeBoundOnDate(props.min, endState.getDate())),
  computed(() => timeBoundOnDate(props.max, endState.getDate())),
)

const startError = computed(() => {
  const { hour, minute, second } = startState.dateValue
  const { isTimeDisabled } = startTimeBound

  return (
    startReversed.value ||
    isDateDisabled(startState.getDate()) ||
    isTimeDisabled.hour(hour) ||
    isTimeDisabled.minute(hour, minute) ||
    isTimeDisabled.second(hour, minute, second)
  )
})
const endError = computed(() => {
  if (!props.range) return false

  const { hour, minute, second } = endState.dateValue
  const { isTimeDisabled } = endTimeBound

  return (
    startReversed.value ||
    isDateDisabled(endState.getDate()) ||
    isTimeDisabled.hour(hour) ||
    isTimeDisabled.minute(hour, minute) ||
    isTimeDisabled.second(hour, minute, second)
  )
})
const hasError = computed(() => startError.value || endError.value)
const noActionMode = computed(() => props.type !== 'datetime' && props.noAction)

watch(() => props.type, parseFormat)
watch([() => props.type, () => props.type === 'week' && weekStart.value], () => {
  const value = props.value ?? (lastValue.value ? lastValue.value.split('|') : null)

  parseValue(value)
  firstSelected.value = undefined
  lastValue.value = hasDateValue(value) ? getStringValue() : ''
  nextTick(() => datePanel.value?.refreshCalendar(currentState.value))
})
watch(
  () => props.value,
  value => {
    parseValue(value)

    lastValue.value = hasDateValue(value) ? getStringValue() : ''
  },
  { immediate: true },
)
watch(
  () => props.type,
  value => {
    const hasWeek = value === 'week'
    const hasMonth = value !== 'year' && !hasWeek
    const hasDate = hasMonth && value !== 'month' && !hasWeek

    startState.enabled.year = true
    endState.enabled.year = true
    startState.enabled.month = hasMonth
    endState.enabled.month = hasMonth
    startState.enabled.date = hasDate
    endState.enabled.date = hasDate
    startState.enabled.week = hasWeek
    endState.enabled.week = hasWeek
  },
  { immediate: true },
)
watch(() => props.format, parseFormat, { immediate: true })
watch(
  () => props.visible,
  value => {
    currentVisible.value = value
  },
)
watch(currentVisible, value => {
  if (value) {
    updatePopper()
    nextTick(() => datePanel.value?.refreshCalendar(currentState.value))
  } else {
    firstSelected.value = undefined
  }
})
watch(focused, value => {
  if (value) {
    emitEvent(props.onFocus)
  } else {
    emitEvent(props.onBlur)
  }
})
watch(currentState, value => {
  if (!props.unitReadonly && currentVisible.value) {
    emitEvent(props.onChangeCol, getCurrentState().column, value)
  }
})
watch(
  () => startState.column,
  value => {
    if (!props.unitReadonly && currentVisible.value && currentState.value === 'start') {
      emitEvent(props.onChangeCol, value, 'start')
    }
  },
)
watch(
  () => endState.column,
  value => {
    if (!props.unitReadonly && currentVisible.value && currentState.value === 'end') {
      emitEvent(props.onChangeCol, value, 'end')
    }
  },
)
watch(
  () => props.disabled,
  value => {
    if (value) {
      setVisible(false)
      handleBlur()
    }
  },
)
watch(readonly, value => {
  if (value) {
    setVisible(false)
  }
})

defineExpose({
  idFor,
  currentVisible,
  focused,
  isHover,
  startState,
  endState,
  currentState,
  startError,
  endError,
  wrapper,
  reference,
  popper,
  start: startInput,
  end: endInput,
  panel: datePanel,
  updatePopper,
  focus: (options?: FocusOptions) => reference.value?.focus(options),
  blur: () => reference.value?.blur(),
})

function createDateState() {
  const units: DateUnitType[] = ['year', 'month', 'week', 'date', 'hour', 'minute', 'second']
  const { currentColumn, enabled, resetColumn, enterColumn } = useColumn(units, undefined, () => [
    ...new Set([...dateUnitOrder.value, ...units]),
  ])

  const dateValue = reactive({
    year: 1970,
    month: 1, // 1 ~ 12
    week: 1, // 1 ~ 53
    date: 1,
    hour: 0,
    minute: 0,
    second: 0,
  })
  const activated = reactive({
    year: false,
    month: false,
    week: false,
    date: false,
    hour: false,
    minute: false,
    second: false,
  })

  let valueRecord = { ...dateValue }
  let activatedRecord = { ...activated }

  return reactive({
    column: currentColumn,
    enabled,
    activated,
    dateValue,
    resetColumn,
    enterColumn,
    panelValue: computed(() => {
      if (props.type !== 'week') return dateValue
      const date = yearWeekToDate(dateValue.year, dateValue.week, weekStart.value)
      return {
        ...dateValue,
        year: date.getFullYear(),
        month: date.getMonth() + 1,
        date: date.getDate(),
      }
    }),
    panelActivated: computed(() => {
      if (props.type !== 'week') return activated
      const selected = activated.year && activated.week
      return { ...activated, year: selected, month: selected, date: selected }
    }),
    setDate: (date: Date, withTime = true) => {
      weekPrefix = null
      if (props.type === 'week') date = startOfWeek(date, weekStart.value)

      dateValue.year =
        props.type === 'week' ? getWeekYear(date, weekStart.value) : date.getFullYear()
      dateValue.month = date.getMonth() + 1
      dateValue.date = date.getDate()
      dateValue.week = getWeekOfYear(date, weekStart.value)

      if (withTime) {
        dateValue.hour = date.getHours()
        dateValue.minute = date.getMinutes()
        dateValue.second = date.getSeconds()
      }
    },
    getDate: () => {
      if (props.type === 'week') {
        return yearWeekToDate(dateValue.year, dateValue.week, weekStart.value)
      }

      return new Date(
        dateValue.year,
        dateValue.month - 1,
        dateValue.date,
        dateValue.hour,
        dateValue.minute,
        dateValue.second,
      )
    },
    record() {
      valueRecord = { ...dateValue }
      activatedRecord = { ...activated }
    },
    restore() {
      Object.assign(dateValue, valueRecord)
      Object.assign(activated, activatedRecord)
    },
  })
}

function getCurrentState() {
  return currentState.value === 'start' ? startState : endState
}

function rawValueToDate(value: Dateable, defaultValue = new Date(props.today)) {
  let date = toDate(value)

  if (Number.isNaN(date.getTime())) {
    date = defaultValue
  }

  return date
}

function hasDateValue(value: Dateable | Dateable[] | null | undefined): boolean {
  return Array.isArray(value) ? value.some(hasDateValue) : value != null && value !== ''
}

function parseValue<T extends Dateable | null>(value: T | T[]) {
  if (!Array.isArray(value)) {
    value = [value, value]
  }

  for (let i = 0; i < 2; ++i) {
    const date = rawValueToDate(value[i] ?? '')
    const state = i === 0 ? startState : endState

    state.setDate(date)
    toggleActivated(hasDateValue(value[i]), i === 0 ? 'start' : 'end')

    if (!props.range) break
  }
}

function parseDateUnitOrder() {
  const orderSet = new Set<DateUnitType>()

  // to ignore 'xxx'
  let inQuotation = false

  for (let i = 0, len = props.format.length; i < len; ++i) {
    const char = props.format.charAt(i)

    if (char === "'") {
      inQuotation = !inQuotation
    } else if (!inQuotation) {
      switch (char) {
        case 'Y':
        case 'y':
          orderSet.add('year')
          break
        case 'M':
          orderSet.add('month')
          break
        case 'd':
          orderSet.add('date')
          break
        case 'W':
        case 'w':
          if (props.type === 'week') {
            orderSet.add('week')
          }
          break
      }
    }
  }

  dateUnitOrder.value = [...orderSet]

  if (props.type === 'week') {
    dateUnitOrder.value = dateUnitOrder.value.filter(type => type === 'year' || type === 'week')
    if (!dateUnitOrder.value.includes('year')) dateUnitOrder.value.push('year')
    if (!dateUnitOrder.value.includes('week')) dateUnitOrder.value.push('week')
  }
}

function parseTimeUnitEnabled() {
  const isDatetime = props.type === 'datetime'

  ;[startState, endState].forEach(state => {
    state.enabled.hour = false
    state.enabled.minute = false
    state.enabled.second = false

    if (isDatetime && props.format) {
      // to ignore 'H', 'm' and 's'
      let inQuotation = false

      for (let i = 0, len = props.format.length; i < len; ++i) {
        const char = props.format.charAt(i)

        if (char === "'") {
          inQuotation = !inQuotation
        } else if (!inQuotation) {
          switch (char) {
            case 'H':
              state.enabled.hour = true
              break
            case 'm':
              state.enabled.minute = true
              break
            case 's':
              state.enabled.second = true
              break
          }
        }
      }
    }
  })
}

function parseFormat() {
  parseDateUnitOrder()
  parseTimeUnitEnabled()
}

function toggleActivated(value: boolean, valueType?: 'start' | 'end') {
  const states = valueType
    ? valueType === 'start'
      ? [startState]
      : [endState]
    : [startState, endState]

  states.forEach(state => {
    ;(Object.keys(state.activated) as DateUnitType[]).forEach(type => {
      state.activated[type] = value
    })
  })
}

function getStringValue() {
  return Array.isArray(currentValue.value) ? currentValue.value.join('|') : currentValue.value
}

function isDateDisabled(date: Date) {
  if (props.type === 'week') {
    const start = startOfWeek(date, weekStart.value)

    for (let day = 0; day < 7; ++day) {
      const current = new Date(start)
      current.setDate(current.getDate() + day)
      current.setHours(0, 0, 0, 0)

      if (isDayDisabled(current)) return true
    }

    return false
  }

  return isDayDisabled(date)
}

function isDayDisabled(date: Date) {
  if (typeof props.disabledDate === 'function') {
    if (props.disabledDate(date)) {
      return true
    }
  }

  const time = date.getTime()

  if (reversed.value) {
    if (time > max.value && time < min.value) {
      return true
    }
  } else {
    if (time < min.value || time > max.value) {
      return true
    }
  }

  return false
}

function setVisible(visible: boolean) {
  if (currentVisible.value === visible) return

  currentVisible.value = visible

  emit('update:visible', visible)
  emitEvent(props.onToggle, visible)
}

function emitChange() {
  if (hasError.value) {
    parseValue(lastValue.value.split('|'))
    return
  }

  if (lastValue.value !== getStringValue()) {
    lastValue.value = getStringValue()

    const emitValues: number[] = []
    const formattedValues: unknown[] = []

    const valueFormat = props.valueFormat
    const formatValue: DatePickerFormatFn =
      typeof valueFormat === 'function'
        ? valueFormat
        : valueFormat
          ? (timestamp, type) =>
            format(
              timestamp,
              !Array.isArray(valueFormat)
                ? valueFormat
                : type === 'start'
                  ? valueFormat[0]
                  : valueFormat[1],
            )
          : timestamp => timestamp

    for (let i = 0; i < 2; ++i) {
      if (props.type === 'year') {
        emitValues[i] = new Date(
          i === 0 ? startState.dateValue.year : endState.dateValue.year,
          0,
        ).getTime()
      } else if (props.type !== 'datetime') {
        const date = (i === 0 ? startState : endState).getDate()
        date.setHours(0, 0, 0, 0)
        emitValues[i] = date.getTime()
      } else {
        emitValues[i] = (i === 0 ? startState : endState).getDate().getTime()
      }

      formattedValues[i] = formatValue(emitValues[i], i === 0 ? 'start' : 'end')

      if (!props.range) break
    }

    const emitValue = props.range ? emitValues : emitValues[0]
    const formattedValue = props.range ? formattedValues : formattedValues[0]

    toggleActivated(true)
    emit('update:value', emitValue)
    emit('update:formatted-value', formattedValue)
    setFieldValue(emitValue)
    emitEvent(props.onChange as DatePickerChangeEvent, emitValue)
    validateField()
  }
}

function finishInput(shouldChange = true) {
  weekPrefix = null
  setVisible(false)
  firstSelected.value = undefined

  shouldChange && emitChange()
  startState.resetColumn()
  endState.resetColumn()
}

function verifyValue(type: DateUnitType) {
  const dateValue = getCurrentState().dateValue

  switch (type) {
    case 'year': {
      dateValue.year = boundRange(dateValue.year, 1970, 9999)
      break
    }
    case 'month': {
      dateValue.month = boundRange(dateValue.month, 1, 12)
      break
    }
    case 'week': {
      dateValue.week = boundRange(
        dateValue.week,
        1,
        getWeeksInYear(dateValue.year, weekStart.value),
      )
      break
    }
    case 'date': {
      const month = dateValue.month

      let lastDay

      if (month < 7) {
        if (month !== 2) {
          lastDay = 30 + (month % 2)
        } else {
          if (isLeapYear(dateValue.year)) {
            lastDay = 29
          } else {
            lastDay = 28
          }
        }
      } else {
        lastDay = 31 - (month % 2)
      }

      dateValue.date = boundRange(dateValue.date, 1, lastDay)
      break
    }
    case 'hour':
    case 'minute':
    case 'second': {
      dateValue[type] = boundRange(dateValue[type], 0, type === 'hour' ? 23 : 59)
      dateValue[type] = Math.round(dateValue[type] / getStep(type)) * getStep(type)
    }
  }
}

function handleFocused() {
  if (props.disabled) return

  focused.value = true

  timer.focus = setTimeout(() => {
    if (focused.value) {
      if (currentState.value === 'start') {
        startInput.value?.focus()
      } else {
        endInput.value?.focus()
      }
    }
  }, 120)
}

function handleBlur() {
  clearTimeout(timer.focus)

  focused.value = false
  startInput.value?.blur()
  endInput.value?.blur()
}

function showPanel(event: Event) {
  if (props.disabled || readonly.value) return

  const target = event.target as Node

  setVisible(true)

  if (wrapper.value && target) {
    const unitSelector = `.${nh.be('unit')}, .${nh.be('label')}`
    const hitUnit = !!(target as Element).closest?.(unitSelector)

    if (!hitUnit) {
      startState.column = null
      endState.column = null
    }

    const endInputEl = props.range ? wrapper.value.querySelectorAll(`.${nh.be('input')}`)[1] : null

    if (hitUnit && endInputEl?.contains(target)) {
      toggleCurrentState('end')
    } else {
      toggleCurrentState('start')
    }
  }

  handleFocused()
}

function handleInput(value: number) {
  const state = getCurrentState()
  const type = state.column

  if (!type) return

  handleInputNumber(type, value)

  const complete =
    type === 'week' ? weekPrefix === null : state.dateValue[type] >= (type === 'year' ? 1000 : 10)
  if (complete) {
    state.enterColumn('next', false)
  }
}

function handleInputNumber(type: DateUnitType, number: number) {
  const state = getCurrentState()
  if (type === 'week') {
    // 保留首位数字，使 02 能输入第二周，同时保持日期模型有效。
    state.dateValue.week = (weekPrefix ?? 0) * 10 + number
    weekPrefix = weekPrefix === null ? number : null
    setActivatedTrue(type)
  } else {
    const prev = state.dateValue[type]

    if (state.activated[type] && prev > 0 && prev < (type === 'year' ? 1000 : 10)) {
      state.dateValue[type] = prev * 10 + number
    } else {
      state.dateValue[type] = number
      setActivatedTrue(type)
    }
  }

  type !== 'year' && verifyValue(type)

  if (props.type === 'week' && type === 'year' && state.dateValue.year >= 1000) {
    verifyValue('week')
  }
  emitEvent(props.onInput, type, state.dateValue[type])
}

function setActivatedTrue(type: DateUnitType) {
  const activated = getCurrentState().activated

  if (type === 'date') {
    activated.year = true
    activated.month = true
  } else if (type === 'month' || type === 'week') {
    activated.year = true
  } else if (type === 'minute') {
    activated.hour = true
  } else if (type === 'second') {
    activated.hour = true
    activated.minute = true
  }

  activated[type] = true
}

function handleInputFocus(type: DateUnitType) {
  weekPrefix = null
  getCurrentState().column = type
}

function isTimeType(type: DateUnitType): type is TimeType {
  return ['hour', 'minute', 'second'].includes(type)
}

function handleAdjust(adjustType: 'plus' | 'minus', ctrlKey: boolean) {
  weekPrefix = null
  const isPlus = adjustType === 'plus'
  const sign = isPlus ? 1 : -1
  const state = getCurrentState()
  const type = state.column

  if (!type) return

  if (state.enabled[type]) {
    if (isTimeType(type)) {
      state.dateValue[type] += sign * (ctrlKey ? getCtrlStep(type) : getStep(type))
    } else {
      if (ctrlKey) {
        if (type === 'year') {
          state.dateValue.year += sign * 10
        } else {
          state.dateValue[type === 'date' ? 'month' : 'year'] += sign
        }
      } else {
        state.dateValue[type] += sign
      }

      if (props.type === 'week' && (type === 'year' || ctrlKey)) {
        verifyValue('year')
        verifyValue('week')
      }
      computeDate()
      updateDateActivated(type)
    }

    verifyValue(type)
    if (type === 'week' && state.dateValue.week < 10) weekPrefix = state.dateValue.week
    emitEvent(props[isPlus ? 'onPlus' : 'onMinus'], type, state.dateValue[type])
    datePanel.value?.refreshCalendar(currentState.value)
  }
}

function handlePlus(ctrlKey: boolean) {
  handleAdjust('plus', ctrlKey)
}

function handleMinus(ctrlKey: boolean) {
  handleAdjust('minus', ctrlKey)
}

function computeDate() {
  const state = getCurrentState()

  if (props.type === 'week') {
    state.setDate(state.getDate())
    return
  }

  const dateValue = state.dateValue
  const date = new Date(dateValue.year, dateValue.month - 1, dateValue.date)

  dateValue.year = date.getFullYear()
  dateValue.month = date.getMonth() + 1
  dateValue.date = date.getDate()
}

function fallbackFocus() {
  requestAnimationFrame(() => {
    handleBlur()
    reference.value?.focus()
  })
}

function handleEnter() {
  if (hasError.value) return

  fallbackFocus()
  finishInput()
  emitEvent(props.onEnter)
}

function handleCancel() {
  fallbackFocus()
  parseValue(lastValue.value.split('|'))
  finishInput(false)
  emitEvent(props.onCancel)
}

function handleClear(finish = true) {
  if (props.disabled || readonly.value) return

  if (props.clearable) {
    nextTick(() => {
      const emitValue = props.range ? ([] as number[]) : null

      parseValue(null)
      finish && finishInput(false)
      emit('update:value', emitValue)
      emit('update:formatted-value', props.range ? [] : null)
      emitEvent(props.onChange as DatePickerChangeEvent, emitValue)
      emitEvent(props.onClear)
      clearField(emitValue!)
      finish && handleBlur()

      lastValue.value = ''
      firstSelected.value = undefined

      nextTick(() => {
        toggleActivated(false)
      })
    })
  }
}

function handleShortcut(name: string, value: Dateable | Dateable[]) {
  fallbackFocus()
  parseValue(value)
  emitEvent(props.onShortcut as (name: string, value: Dateable | Dateable[]) => void, name, value)
  finishInput()
}

// 只有时分秒
function getStep(type: TimeType) {
  return props.steps[type === 'hour' ? 0 : type === 'minute' ? 1 : 2] || 1
}

// 只有时分秒
function getCtrlStep(type: TimeType) {
  return props.ctrlSteps[type === 'hour' ? 0 : type === 'minute' ? 1 : 2] || 1
}

function handleDateHover(hoverDate: Date | null) {
  if (props.range && hoverDate) {
    hoveredDate.value = hoverDate

    if (firstSelected.value !== undefined) {
      updatePanelRange(+normalizePanelDate(hoverDate))
    }
  }
}

/** 将面板选择统一转换为对应日期单位的起始日。 */
function normalizePanelDate(date: Date) {
  if (props.type === 'week') return startOfWeek(date, weekStart.value)
  if (props.type === 'year') return new Date(date.getFullYear(), 0, 1)
  if (props.type === 'month') return new Date(date.getFullYear(), date.getMonth(), 1)

  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

function updatePanelValue(date: Date, valueType: 'start' | 'end') {
  const state = valueType === 'start' ? startState : endState
  state.setDate(date, false)
  updateDateActivated(props.type === 'datetime' ? 'date' : props.type, valueType)
}

function updatePanelRange(time: number) {
  const first = firstSelected.value!
  updatePanelValue(new Date(Math.min(first, time)), 'start')
  updatePanelValue(new Date(Math.max(first, time)), 'end')
}

function handlePanelChange(date: Date) {
  date = normalizePanelDate(date)

  if (!props.range) {
    updatePanelValue(date, 'start')

    if (noActionMode.value) handleEnter()

    return
  }

  if (firstSelected.value === undefined) {
    firstSelected.value = +date
    updatePanelRange(+date)
  } else {
    updatePanelRange(+date)

    verifyRangeValue()
    firstSelected.value = undefined

    if (noActionMode.value) handleEnter()
  }
}

function handleTimeChange(valueType: 'start' | 'end', type: TimeType, time: number) {
  const state = valueType === 'start' ? startState : endState

  state.dateValue[type] = time
  updateDateActivated('hour', valueType)
  updateDateActivated('minute', valueType)
  updateDateActivated('second', valueType)
}

function updateDateActivated(type: DateUnitType, valueType?: 'start' | 'end') {
  const state = valueType ? (valueType === 'start' ? startState : endState) : getCurrentState()

  if (type === 'month' || type === 'week') {
    state.activated.year = true
  } else if (type === 'date') {
    state.activated.year = true
    state.activated.month = true
  }

  state.activated[type] = true
}

function verifyRangeValue() {
  if (!props.range) return

  const startDate = startState.getDate()
  const endDate = endState.getDate()

  if (startDate.getTime() > endDate.getTime()) {
    startState.setDate(endDate)
    endState.setDate(startDate)
  }
}

function toggleCurrentState(type: 'start' | 'end') {
  currentState.value = type
}

function enterColumn(type: 'prev' | 'next') {
  weekPrefix = null
  if (props.range) {
    if (type === 'prev' && currentState.value === 'start' && !startState.column) {
      toggleCurrentState('end')
    }

    const state = getCurrentState()
    const currentColumn = state.column

    state.enterColumn(type, !currentColumn)

    if (currentColumn === state.column) {
      const isStart = currentState.value === 'start'
      const otherState = isStart ? endState : startState

      otherState.resetColumn(null, type === 'prev')
      toggleCurrentState(isStart ? 'end' : 'start')
    }
  } else {
    startState.enterColumn(type)
  }
}

function handleStartInput(type: DateUnitType) {
  toggleCurrentState('start')
  handleInputFocus(type)

  nextTick(() => {
    datePanel.value?.refreshCalendar('start')
  })
}

function handleEndInput(type: DateUnitType) {
  toggleCurrentState('end')
  handleInputFocus(type)

  nextTick(() => {
    datePanel.value?.refreshCalendar('end')
  })
}

function handleClickOutside() {
  emitEvent(props.onClickOutside)

  if (props.outsideClose && currentVisible.value) {
    finishInput(!noActionMode.value && !props.outsideCancel)
    handleBlur()
    emitEvent(props.onOutsideClose)
  }
}
</script>

<template>
  <div
    :id="idFor"
    ref="wrapper"
    :class="className"
    role="group"
    :aria-disabled="toAttrValue(props.disabled)"
    :aria-expanded="toAttrValue(currentVisible)"
    aria-haspopup="dialog"
    :aria-labelledby="labelId"
    @click="showPanel"
  >
    <div
      ref="reference"
      :class="selectorClass"
      tabindex="0"
      @keydown.space.prevent="showPanel"
      @keydown.backspace.prevent="handleClear(false)"
    >
      <div
        v-if="hasPrefix"
        :class="[nh.be('icon'), nh.be('prefix')]"
        :style="{ color: props.prefixColor }"
      >
        <slot name="prefix">
          <Renderer :renderer="props.slots.prefix">
            <Icon :icon="props.prefix"></Icon>
          </Renderer>
        </slot>
      </div>
      <div :class="nh.be('control')">
        <DateControl
          ref="start"
          :unit-type="currentState === 'start' ? startState.column! : ''"
          :enabled="startState.enabled"
          :activated="startState.activated"
          :date-value="startState.dateValue"
          :locale="mergedLocale"
          :week-start="weekStart"
          :steps="props.steps"
          :ctrl-steps="props.ctrlSteps"
          :focused="focused"
          :visible="currentVisible"
          :date-separator="dateSeparator"
          :time-separator="props.timeSeparator"
          :filler="props.filler"
          :labels="props.labels"
          :has-error="startError"
          :placeholder="startPlaceholder"
          :readonly="props.unitReadonly"
          :labeled-by="labelId"
          :date-unit-order="dateUnitOrder"
          @input="handleInput"
          @plus="handlePlus"
          @minus="handleMinus"
          @enter="handleEnter"
          @cancel="handleCancel"
          @unit-focus="handleStartInput"
          @prev-unit="enterColumn('prev')"
          @next-unit="enterColumn('next')"
          @blur="startState.column = null"
        ></DateControl>
        <template v-if="props.range">
          <div :class="nh.be('exchange')">
            <slot name="exchange">
              <Renderer :renderer="props.slots.exchange">
                <Icon v-bind="icons.exchange" style="padding-top: 1px"></Icon>
              </Renderer>
            </slot>
          </div>
          <DateControl
            ref="end"
            :unit-type="currentState === 'end' ? endState.column! : ''"
            :enabled="endState.enabled"
            :activated="endState.activated"
            :date-value="endState.dateValue"
            :locale="mergedLocale"
            :week-start="weekStart"
            :steps="props.steps"
            :ctrl-steps="props.ctrlSteps"
            :focused="focused"
            :visible="currentVisible"
            :date-separator="dateSeparator"
            :time-separator="props.timeSeparator"
            :filler="props.filler"
            :labels="props.labels"
            :has-error="endError"
            :placeholder="endPlaceholder"
            :readonly="props.unitReadonly"
            :labeled-by="labelId"
            :date-unit-order="dateUnitOrder"
            @input="handleInput"
            @plus="handlePlus"
            @minus="handleMinus"
            @enter="handleEnter"
            @cancel="handleCancel"
            @unit-focus="handleEndInput"
            @prev-unit="enterColumn('prev')"
            @next-unit="enterColumn('next')"
            @blur="endState.column = null"
          ></DateControl>
        </template>
      </div>
      <div
        v-if="!props.noSuffix"
        :class="[nh.be('icon'), nh.be('suffix')]"
        :style="{
          color: props.suffixColor,
          opacity: showClear || props.loading ? '0%' : '',
        }"
      >
        <slot name="suffix">
          <Renderer :renderer="props.slots.suffix">
            <Icon v-bind="icons.calendar" :icon="props.suffix || icons.calendar.icon"></Icon>
          </Renderer>
        </slot>
      </div>
      <div
        v-else-if="props.clearable || props.loading"
        :class="[nh.be('icon'), nh.bem('icon', 'placeholder'), nh.be('suffix')]"
      ></div>
      <Transition :name="nh.ns('fade')" appear>
        <button
          v-if="showClear"
          :class="[nh.be('icon'), nh.be('clear')]"
          type="button"
          tabindex="-1"
          :aria-label="mergedLocale.ariaLabel.clear"
          @click.stop="handleClear()"
        >
          <Icon v-bind="icons.clear" label="clear"></Icon>
        </button>
        <div v-else-if="props.loading" :class="[nh.be('icon'), nh.be('loading')]">
          <Icon
            v-bind="icons.loading"
            :effect="props.loadingEffect || icons.loading.effect"
            :icon="props.loadingIcon || icons.loading.icon"
            label="loading"
          ></Icon>
        </div>
      </Transition>
    </div>
    <Popper
      ref="popper"
      :class="[nh.be('popper'), nh.ns('calendar-vars'), nh.ns('time-picker-vars'), nh.bs('vars')]"
      :visible="currentVisible"
      :to="transferTo"
      :transition="props.transitionName"
      :alive="props.popperAlive ?? !transferTo"
      @click.stop="handleFocused"
      @before-enter="staticWheel = true"
      @before-leave="staticWheel = true"
      @after-enter="staticWheel = false"
      @after-leave="staticWheel = false"
    >
      <DatePanel
        ref="panel"
        :type="props.type"
        :start-value="startState.panelValue"
        :end-value="endState.panelValue"
        :start-activated="startState.panelActivated"
        :end-activated="endState.panelActivated"
        :value-type="currentState"
        :shortcuts="props.shortcuts"
        :confirm-text="props.confirmText"
        :cancel-text="props.cancelText"
        :today="props.today"
        :no-action="props.noAction"
        :steps="props.steps"
        :range="props.range"
        :min="Number.isFinite(min) ? min : undefined"
        :max="Number.isFinite(max) ? max : undefined"
        :disabled-date="isDateDisabled"
        :disabled-time="startTimeBound.isTimeDisabled"
        :end-disabled-time="endTimeBound.isTimeDisabled"
        :has-error="hasError"
        :selecting-type="hoveredLarge ? 'end' : 'start'"
        :locale="mergedLocale"
        :week-start="weekStart"
        :static-wheel="staticWheel"
        :shortcuts-placement="props.shortcutsPlacement"
        :labeled-by="labelId"
        @shortcut="handleShortcut"
        @change="handlePanelChange"
        @confirm="handleEnter"
        @cancel="handleCancel"
        @hover="handleDateHover"
        @time-change="handleTimeChange"
      >
        <template v-if="$slots.panelTitle || props.slots.panelTitle" #title="titleParams">
          <slot name="panelTitle" v-bind="titleParams">
            <Renderer :renderer="props.slots.panelTitle" :data="titleParams"></Renderer>
          </slot>
        </template>
        <template v-if="$slots.panelYear || props.slots.panelYear" #year="yearParams">
          <slot name="panelYear" v-bind="yearParams">
            <Renderer :renderer="props.slots.panelYear" :data="yearParams"></Renderer>
          </slot>
        </template>
        <template v-if="$slots.panelMonth || props.slots.panelMonth" #month="monthParams">
          <slot name="panelMonth" v-bind="monthParams">
            <Renderer :renderer="props.slots.panelMonth" :data="monthParams"></Renderer>
          </slot>
        </template>
        <template v-if="$slots.panelWeek || props.slots.panelWeek" #week="weekParams">
          <slot name="panelWeek" v-bind="weekParams">
            <Renderer :renderer="props.slots.panelWeek" :data="weekParams"></Renderer>
          </slot>
        </template>
        <template v-if="$slots.panelDate || props.slots.panelDate" #date="dateParams">
          <slot name="panelDate" v-bind="dateParams">
            <Renderer :renderer="props.slots.panelDate" :data="dateParams"></Renderer>
          </slot>
        </template>
      </DatePanel>
    </Popper>
  </div>
</template>
