import { createApp } from 'vue'
import naive from 'naive-ui'
import App from './App.vue'
import { router } from './app/router'
import { pinia } from './app/pinia'
import './style.css'

createApp(App).use(pinia).use(router).use(naive).mount('#app')
