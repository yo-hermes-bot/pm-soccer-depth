import { createApp } from 'vue'
import { createPinia } from 'pinia'
import '@fontsource-variable/archivo/standard.css'
import '@fontsource-variable/jetbrains-mono/wght.css'
import App from './App.vue'
import { applyTheme, prefersDarkScheme } from './shared/theme'
import './style.css'

applyTheme(prefersDarkScheme() ? 'dark' : 'light')
createApp(App).use(createPinia()).mount('#app')
