import 'vexip-ui/css/index.css'
import 'vexip-ui/themes/dark/index.css'

import { createApp } from 'vue'

import App from './App.vue'
import { install } from 'vexip-ui'

createApp(App).use(install).mount('#app')
