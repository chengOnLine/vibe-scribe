import { createApp } from 'vue'
import naive from 'naive-ui'
import { config as configureMarkdown, XSSPlugin } from 'md-editor-v3'
import 'md-editor-v3/lib/style.css'
import App from './App.vue'
import { router } from './app/router'
import { pinia } from './app/pinia'
import './style.css'

configureMarkdown({
  markdownItPlugins(plugins) {
    return [...plugins, { type: 'xss', plugin: XSSPlugin, options: {} }]
  },
})

createApp(App).use(pinia).use(router).use(naive).mount('#app')
