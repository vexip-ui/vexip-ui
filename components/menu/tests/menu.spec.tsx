import { MenuItem } from '@/components/menu-item'
import { MenuGroup } from '@/components/menu-group'

import { nextTick } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { createRouter, createWebHistory } from 'vue-router'
import { mount } from '@vue/test-utils'

import { Home, User } from 'lucide-vue-next'
import { Menu } from '..'

import type { RouteRecordRaw } from 'vue-router'
import type { MenuExposed, MenuOptions } from '..'

const nestedOptions: MenuOptions[] = [
  {
    label: 'A',
    children: [
      {
        label: 'A1',
        children: [
          {
            label: 'A1a',
            children: [
              { label: 'A1a1', children: [{ label: 'A1a1-child' }] },
              { label: 'A1a2', children: [{ label: 'A1a2-child' }] },
            ],
          },
          { label: 'A1b', children: [{ label: 'A1b-child' }] },
        ],
      },
      { label: 'A2', children: [{ label: 'A2-child' }] },
    ],
  },
  {
    label: 'B',
    children: [
      { label: 'B1', children: [{ label: 'B1-child', children: [{ label: 'B1-leaf' }] }] },
    ],
  },
]

function createMenuRouter() {
  function createRoute(option: MenuOptions, root = false): RouteRecordRaw {
    return {
      path: root ? `/${option.label}` : option.label,
      component: {},
      meta: { label: option.label, name: option.label },
      children: option.children?.map(child => createRoute(child)),
    }
  }

  return createRouter({
    history: createWebHistory(),
    routes: nestedOptions.map(option => createRoute(option, true)),
  })
}

const menuLevels = [
  { name: 'first-level', parents: [], siblings: ['A', 'B'] },
  { name: 'second-level', parents: ['A'], siblings: ['A1', 'A2'] },
  { name: 'third-level', parents: ['A', 'A1'], siblings: ['A1a', 'A1b'] },
  { name: 'fourth-level', parents: ['A', 'A1', 'A1a'], siblings: ['A1a1', 'A1a2'] },
] as const

function findMenuItem(wrapper: ReturnType<typeof mount>, label: string) {
  return wrapper
    .findAll('.vxp-menu__item')
    .find(item => item.find('.vxp-menu__title').text() === label)!
}

describe('Menu', () => {
  it('render', () => {
    const wrapper = mount(() => (
      <Menu>
        <MenuItem>{'1'}</MenuItem>
        <MenuItem>{'2'}</MenuItem>
      </Menu>
    ))
    const items = wrapper.findAll('.vxp-menu__item')

    expect(wrapper.find('.vxp-menu').classes()).toContain('vxp-menu-vars')
    expect(items.length).toEqual(2)
    expect(items[0].text()).toEqual('1')
    expect(items[1].text()).toEqual('2')
  })

  it('active', async () => {
    const wrapper = mount(Menu, {
      props: { active: '2' },
      slots: {
        default: () => (
          <>
            <MenuItem label={'1'}>{'1'}</MenuItem>
            <MenuItem label={'2'}>{'2'}</MenuItem>
          </>
        ),
      },
    })
    const items = wrapper.findAll('.vxp-menu__item')

    expect(items[0].classes()).not.toContain('vxp-menu__item--selected')
    expect(items[1].classes()).toContain('vxp-menu__item--selected')

    await wrapper.setProps({ active: '1' })
    expect(items[0].classes()).toContain('vxp-menu__item--selected')
    expect(items[1].classes()).not.toContain('vxp-menu__item--selected')
  })

  it('with icon', () => {
    const wrapper = mount(() => (
      <Menu>
        <MenuItem icon={Home}>{'1'}</MenuItem>
        <MenuItem icon={User}>{'2'}</MenuItem>
      </Menu>
    ))
    const items = wrapper.findAll('.vxp-menu__item')

    expect(items[0].find('.vxp-menu__icon').exists()).toBe(true)
    expect(items[0].findComponent(Home).exists()).toBe(true)
    expect(items[1].findComponent(User).exists()).toBe(true)
  })

  it('select menu', async () => {
    const onSelect = vi.fn()
    const wrapper = mount(() => (
      <Menu onSelect={onSelect}>
        <MenuItem label={'1'}>{'1'}</MenuItem>
        <MenuItem label={'2'}>{'2'}</MenuItem>
      </Menu>
    ))
    const items = wrapper.findAll('.vxp-menu__item')
    const labels = items.map(i => i.find('.vxp-menu__label'))

    expect(items[0].classes()).not.toContain('vxp-menu__item--selected')
    expect(items[1].classes()).not.toContain('vxp-menu__item--selected')

    await labels[0].trigger('click')
    expect(items[0].classes()).toContain('vxp-menu__item--selected')
    expect(items[1].classes()).not.toContain('vxp-menu__item--selected')
    expect(onSelect).toHaveBeenCalledTimes(1)
    expect(onSelect).toHaveBeenLastCalledWith('1', {})

    await labels[1].trigger('click')
    expect(items[0].classes()).not.toContain('vxp-menu__item--selected')
    expect(items[1].classes()).toContain('vxp-menu__item--selected')
    expect(onSelect).toHaveBeenCalledTimes(2)
    expect(onSelect).toHaveBeenLastCalledWith('2', {})
  })

  it('disabled', async () => {
    const onSelect = vi.fn()
    const wrapper = mount(() => (
      <Menu onSelect={onSelect}>
        <MenuItem label={'1'} disabled>
          {'1'}
        </MenuItem>
      </Menu>
    ))
    const item = wrapper.find('.vxp-menu__item')

    expect(item.classes()).toContain('vxp-menu__item--disabled')

    await item.find('.vxp-menu__label').trigger('click')
    expect(onSelect).not.toHaveBeenCalled()
    expect(item.classes()).not.toContain('vxp-menu__item--selected')
  })

  it('nesting menu', async () => {
    const onSelect = vi.fn()
    const onExpand = vi.fn()
    const onReduce = vi.fn()
    const wrapper = mount(() => (
      <Menu onSelect={onSelect} onExpand={onExpand} onReduce={onReduce}>
        <MenuItem class={'parent'} label={'1'}>
          {{
            default: () => '1',
            group: () => (
              <>
                <MenuItem label={'1-1'}>{'1-1'}</MenuItem>
                <MenuItem label={'1-2'}>{'1-2'}</MenuItem>
              </>
            ),
          }}
        </MenuItem>
        <MenuItem label={'2'}>{'2'}</MenuItem>
      </Menu>
    ))
    const parent = wrapper.find('.parent')

    await parent.find('.vxp-menu__label').trigger('click')
    expect(onExpand).toHaveBeenCalled()
    expect(onExpand).toHaveBeenCalledWith('1', {})
    expect(parent.classes()).toContain('vxp-menu__item--group-visible')

    await parent.find('.vxp-menu__item').find('.vxp-menu__label').trigger('click')
    expect(onSelect).toHaveBeenCalled()
    expect(onSelect).toHaveBeenLastCalledWith('1-1', {})
    expect(parent.classes()).toContain('vxp-menu__item--son-selected')

    await parent.find('.vxp-menu__label').trigger('click')
    expect(onReduce).toHaveBeenCalled()
    expect(onReduce).toHaveBeenCalledWith('1', {})
  })

  it('accordion', async () => {
    const wrapper = mount(() => (
      <Menu accordion>
        <MenuItem class={'p1'} label={'1'}>
          {{
            default: () => '1',
            group: () => <MenuItem label={'1-1'}>{'1-1'}</MenuItem>,
          }}
        </MenuItem>
        <MenuItem class={'p2'} label={'2'}>
          {{
            default: () => '2',
            group: () => <MenuItem label={'2-1'}>{'2-1'}</MenuItem>,
          }}
        </MenuItem>
      </Menu>
    ))
    const parent1 = wrapper.find('.p1')
    const parent2 = wrapper.find('.p2')

    await parent1.find('.vxp-menu__label').trigger('click')
    expect(parent1.classes()).toContain('vxp-menu__item--group-visible')
    expect(parent2.classes()).not.toContain('vxp-menu__item--group-visible')

    await parent2.find('.vxp-menu__label').trigger('click')
    expect(parent1.classes()).not.toContain('vxp-menu__item--group-visible')
    expect(parent2.classes()).toContain('vxp-menu__item--group-visible')
  })

  it('collapses an expanded group when it is clicked again in accordion mode', async () => {
    const wrapper = mount(Menu, {
      props: { accordion: true, router: createMenuRouter() },
    })
    const parent = findMenuItem(wrapper, 'A')
    const label = parent.find('.vxp-menu__label')

    await label.trigger('click')
    expect(parent.classes()).toContain('vxp-menu__item--group-visible')

    await label.trigger('click')
    expect(parent.classes()).not.toContain('vxp-menu__item--group-visible')
  })

  it.each(menuLevels)(
    'keeps only same-level siblings open for $name in accordion mode',
    async ({ parents, siblings }) => {
      const wrapper = mount(Menu, {
        props: { accordion: true, router: createMenuRouter() },
      })

      for (const label of parents) {
        await findMenuItem(wrapper, label).find('.vxp-menu__label').trigger('click')
      }

      const first = findMenuItem(wrapper, siblings[0])
      const second = findMenuItem(wrapper, siblings[1])

      await first.find('.vxp-menu__label').trigger('click')
      await second.find('.vxp-menu__label').trigger('click')

      expect(first.classes()).not.toContain('vxp-menu__item--group-visible')
      expect(second.classes()).toContain('vxp-menu__item--group-visible')

      for (const label of parents) {
        expect(findMenuItem(wrapper, label).classes()).toContain('vxp-menu__item--group-visible')
      }
    },
  )

  it.each(menuLevels)(
    'toggles an expanded group off at $name without collapsing ancestors',
    async ({ parents, siblings }) => {
      const wrapper = mount(Menu, {
        props: { accordion: true, router: createMenuRouter() },
      })

      for (const label of parents) {
        await findMenuItem(wrapper, label).find('.vxp-menu__label').trigger('click')
      }

      const item = findMenuItem(wrapper, siblings[0])
      await item.find('.vxp-menu__label').trigger('click')
      expect(item.classes()).toContain('vxp-menu__item--group-visible')

      await item.find('.vxp-menu__label').trigger('click')

      expect(item.classes()).not.toContain('vxp-menu__item--group-visible')
      for (const label of parents) {
        expect(findMenuItem(wrapper, label).classes()).toContain('vxp-menu__item--group-visible')
      }
    },
  )

  it.each(menuLevels)(
    'keeps same-level groups independently open for $name without accordion',
    async ({ parents, siblings }) => {
      const wrapper = mount(Menu, {
        props: { accordion: false, router: createMenuRouter() },
      })

      for (const label of parents) {
        await findMenuItem(wrapper, label).find('.vxp-menu__label').trigger('click')
      }

      const first = findMenuItem(wrapper, siblings[0])
      const second = findMenuItem(wrapper, siblings[1])

      await first.find('.vxp-menu__label').trigger('click')
      await second.find('.vxp-menu__label').trigger('click')

      expect(first.classes()).toContain('vxp-menu__item--group-visible')
      expect(second.classes()).toContain('vxp-menu__item--group-visible')

      for (const label of parents) {
        expect(findMenuItem(wrapper, label).classes()).toContain('vxp-menu__item--group-visible')
      }
    },
  )

  it.each(menuLevels)(
    'toggles a group off at $name without accordion',
    async ({ parents, siblings }) => {
      const wrapper = mount(Menu, {
        props: { accordion: false, router: createMenuRouter() },
      })

      for (const label of parents) {
        await findMenuItem(wrapper, label).find('.vxp-menu__label').trigger('click')
      }

      const item = findMenuItem(wrapper, siblings[0])
      await item.find('.vxp-menu__label').trigger('click')
      expect(item.classes()).toContain('vxp-menu__item--group-visible')

      await item.find('.vxp-menu__label').trigger('click')

      expect(item.classes()).not.toContain('vxp-menu__item--group-visible')
      for (const label of parents) {
        expect(findMenuItem(wrapper, label).classes()).toContain('vxp-menu__item--group-visible')
      }
    },
  )

  it.each([true, false])(
    'preserves the expected expanded branch when opening another root with accordion=%s',
    async accordion => {
      const wrapper = mount(Menu, {
        props: { accordion, router: createMenuRouter() },
      })

      for (const label of ['A', 'A1', 'A1a', 'A1a1']) {
        await findMenuItem(wrapper, label).find('.vxp-menu__label').trigger('click')
      }

      await findMenuItem(wrapper, 'B').find('.vxp-menu__label').trigger('click')

      expect(findMenuItem(wrapper, 'B').classes()).toContain('vxp-menu__item--group-visible')
      expect(findMenuItem(wrapper, 'A').classes().includes('vxp-menu__item--group-visible')).toBe(
        !accordion,
      )
      for (const label of ['A1', 'A1a', 'A1a1']) {
        expect(findMenuItem(wrapper, label).classes()).toContain('vxp-menu__item--group-visible')
      }
    },
  )

  it('expands a nested group and its ancestors by label in accordion mode', async () => {
    const wrapper = mount(Menu, {
      props: { accordion: true, router: createMenuRouter() },
    })

    await findMenuItem(wrapper, 'B').find('.vxp-menu__label').trigger('click')
    const menu = wrapper.vm as MenuExposed
    menu.expandItemByLabel('A1a1')
    await nextTick()

    for (const label of ['A', 'A1', 'A1a', 'A1a1']) {
      expect(findMenuItem(wrapper, label).classes()).toContain('vxp-menu__item--group-visible')
    }
    expect(findMenuItem(wrapper, 'B').classes()).not.toContain('vxp-menu__item--group-visible')
  })

  it('restores a later sibling branch after reducing and expanding an accordion menu', async () => {
    const wrapper = mount(Menu, {
      props: { accordion: true, options: nestedOptions },
    })

    await findMenuItem(wrapper, 'B').find('.vxp-menu__label').trigger('click')
    await wrapper.setProps({ reduced: true })
    await wrapper.setProps({ reduced: false })
    await wrapper.trigger('transitionend')
    for (let i = 0; i < 4; ++i) {
      await new Promise(resolve => requestAnimationFrame(resolve))
    }

    expect(findMenuItem(wrapper, 'B').classes()).toContain('vxp-menu__item--group-visible')
    wrapper.unmount()
  })

  it('toggles nested groups by Enter and Space keys in accordion mode', async () => {
    const wrapper = mount(Menu, {
      props: { accordion: true, router: createMenuRouter() },
    })
    const label = findMenuItem(wrapper, 'A').find('.vxp-menu__label')

    await label.trigger('keydown', { code: 'Enter' })
    expect(findMenuItem(wrapper, 'A').classes()).toContain('vxp-menu__item--group-visible')

    await label.trigger('keydown', { code: 'Space' })
    expect(findMenuItem(wrapper, 'A').classes()).not.toContain('vxp-menu__item--group-visible')
  })

  it('does not expand a disabled group or collapse its enabled sibling', async () => {
    const wrapper = mount(() => (
      <Menu accordion>
        <MenuItem label={'disabled'} disabled>
          {{ group: () => <MenuItem label={'disabled child'}></MenuItem> }}
        </MenuItem>
        <MenuItem label={'enabled'}>
          {{ group: () => <MenuItem label={'enabled child'}></MenuItem> }}
        </MenuItem>
      </Menu>
    ))

    const disabled = findMenuItem(wrapper, 'disabled')
    const enabled = findMenuItem(wrapper, 'enabled')

    await enabled.find('.vxp-menu__label').trigger('click')
    await disabled.find('.vxp-menu__label').trigger('click')

    expect(disabled.classes()).not.toContain('vxp-menu__item--group-visible')
    expect(enabled.classes()).toContain('vxp-menu__item--group-visible')
  })

  it('group', () => {
    const wrapper = mount(() => (
      <Menu>
        <MenuGroup label={'group'}>
          <MenuItem>{'1'}</MenuItem>
          <MenuItem>{'2'}</MenuItem>
        </MenuGroup>
      </Menu>
    ))

    expect(wrapper.find('.vxp-menu-group').exists()).toBe(true)
    expect(wrapper.find('.vxp-menu-group').find('.vxp-menu-group__title').text()).toEqual('group')
    expect(wrapper.find('.vxp-menu-group').findAll('.vxp-menu__item').length).toEqual(2)
  })

  it('reduce', async () => {
    const wrapper = mount(() => (
      <Menu reduced>
        <MenuItem>{'1'}</MenuItem>
        <MenuItem>{'2'}</MenuItem>
      </Menu>
    ))

    await nextTick()
    await nextTick()
    expect(wrapper.find('.vxp-menu').classes()).toContain('vxp-menu--reduced')
  })

  it('horizontal', async () => {
    const wrapper = mount(() => (
      <Menu horizontal>
        <MenuItem>{'1'}</MenuItem>
        <MenuItem>{'2'}</MenuItem>
      </Menu>
    ))

    expect(wrapper.find('.vxp-menu').classes()).toContain('vxp-menu--horizontal')
  })

  it('use options', async () => {
    const onSelect = vi.fn()
    const options = [
      {
        label: 'g1',
        group: true,
        children: [
          {
            label: '1',
            name: 'l1',
            icon: Home,
            children: [
              { label: '1-1', meta: { foo: '1-1' } },
              { label: '1-2', meta: { foo: '1-2' } },
            ],
          },
        ],
      },
      {
        label: '2',
        icon: User,
        disabled: true,
      },
    ]
    const wrapper = mount(() => <Menu options={options} onSelect={onSelect}></Menu>)
    const group = wrapper.find('.vxp-menu-group')

    expect(group.exists()).toBe(true)
    expect(group.find('.vxp-menu-group__label').text()).toEqual('g1')
    expect(group.findAll('.vxp-menu__item').length).toEqual(3)

    const parent = group.find('.vxp-menu__item')
    expect(parent.find('.vxp-menu__label').text()).toEqual('l1')
    expect(parent.findComponent(Home).exists()).toBe(true)
    expect(parent.findAll('.vxp-menu__item').length).toEqual(2)

    await parent.find('.vxp-menu__item').find('.vxp-menu__label').trigger('click')
    expect(onSelect).toHaveBeenCalled()
    expect(onSelect).toHaveBeenLastCalledWith('1-1', { foo: '1-1' })

    expect(wrapper.findAll('.vxp-menu__item')[3].exists()).toBe(true)
    expect(wrapper.findAll('.vxp-menu__item')[3].classes()).toContain('vxp-menu__item--disabled')
  })

  it('use router', async () => {
    const testRoute = {
      path: 'c1',
      component: {},
      meta: {
        label: '1-1',
        name: 's1',
      },
    }
    const router = createRouter({
      history: createWebHistory(),
      routes: [
        {
          path: '/m1',
          component: {},
          meta: {
            label: '1',
            name: 'l1',
            icon: Home,
          },
          children: [
            testRoute,
            {
              path: 'c2',
              component: {},
              meta: {
                label: '1-2',
                name: 's2',
              },
            },
          ],
        },
      ],
    })
    const pushRoute = vi.fn()
    router.push = pushRoute
    const wrapper = mount(Menu, {
      props: { router },
    })
    const items = wrapper.findAll('.vxp-menu__item')

    expect(items[0].find('.vxp-menu__label').text()).toEqual('l1')
    expect(items[0].findComponent(Home).exists()).toBe(true)
    expect(items[0].findAll('.vxp-menu__item').length).toEqual(2)

    await items[1].find('.vxp-menu__label').trigger('click')
    expect(pushRoute).toHaveBeenCalledTimes(1)
    expect(pushRoute).toHaveBeenCalledWith(testRoute)

    await wrapper.setProps({ manualRoute: true })
    await nextTick()
    await items[2].find('.vxp-menu__label').trigger('click')
    expect(pushRoute).toHaveBeenCalledTimes(1)
  })

  it('marker type', () => {
    const types = ['top', 'right', 'bottom', 'left', 'none'] as const

    types.forEach(type => {
      const wrapper = mount(() => <Menu marker-type={type}></Menu>)

      if (type === 'top' || type === 'bottom') {
        expect(wrapper.find('.vxp-menu').classes()).toContain('vxp-menu--marker-right')
      } else {
        expect(wrapper.find('.vxp-menu').classes()).toContain(`vxp-menu--marker-${type}`)
      }
    })

    types.forEach(type => {
      const wrapper = mount(() => <Menu horizontal marker-type={type}></Menu>)

      if (type === 'left' || type === 'right') {
        expect(wrapper.find('.vxp-menu').classes()).toContain('vxp-menu--marker-bottom')
      } else {
        expect(wrapper.find('.vxp-menu').classes()).toContain(`vxp-menu--marker-${type}`)
      }
    })
  })
})
