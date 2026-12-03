import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { createUi } from './platform/ui'
import App from './shell/App.vue'
import { router } from './shell/router'

const app = createApp(App)
app.use(createPinia()).use(createUi()).use(router)
await router.isReady()
app.mount('#app')
