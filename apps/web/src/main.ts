import { createApp } from 'vue'
import { createPinia } from 'pinia'
import '@fontsource-variable/archivo/standard.css'
import '@fontsource-variable/jetbrains-mono/wght.css'
import '@fontsource/bricolage-grotesque/600.css'
import '@fontsource/merriweather/300.css'
import '@fontsource/merriweather/700.css'
import App from './App.vue'
import { applyThemeVars } from './shared/theme'
import './style.css'

applyThemeVars(document.documentElement)
createApp(App).use(createPinia()).mount('#app')
