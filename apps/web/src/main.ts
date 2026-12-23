import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { applyThemeVars } from './shared/theme'
import './style.css'

applyThemeVars(document.documentElement)
createApp(App).use(createPinia()).mount('#app')
