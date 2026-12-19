import { createApp } from 'vue'
import App from '@/app/App.vue'
import { router } from '@/app/router'
import '@/styles/tokens.css'
import '@/styles/captured.css'
import '@/styles/base.css'
import '@/features/motion/motion.css'

createApp(App).use(router).mount('#app')
