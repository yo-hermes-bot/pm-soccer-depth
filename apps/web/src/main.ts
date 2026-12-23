import { createApp } from 'vue'
import { createPinia } from 'pinia'
import '@fontsource-variable/archivo/standard.css'
import '@fontsource-variable/jetbrains-mono/wght.css'
import App from './App.vue'
import { applyThemeVars } from './shared/theme'
import './style.css'

applyThemeVars(document.documentElement)
createApp(App).use(createPinia()).mount('#app')
