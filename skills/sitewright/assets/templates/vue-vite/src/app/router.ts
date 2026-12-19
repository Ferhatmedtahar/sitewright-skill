import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { RootLayout } from '@/components/layout/RootLayout'

/**
 * Route table. RootLayout is the parent of every page so the shared header and
 * footer render once. Screens are lazy so each page becomes its own chunk.
 * Add one child per captured page; dynamic pages use params (`projects/:slug`).
 */
export const routes: RouteRecordRaw[] = [
  {
    path: '/',
    component: RootLayout,
    children: [
      { path: '', name: 'home', component: () => import('@/screens/home').then((m) => m.HomeScreen) },
      { path: ':pathMatch(.*)*', name: 'not-found', component: () => import('@/screens/not-found').then((m) => m.NotFoundScreen) },
    ],
  },
]

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  // Same-page anchors (#services) scroll smoothly; new pages start at the top.
  scrollBehavior(to, _from, saved) {
    if (saved) return saved
    if (to.hash) return { el: to.hash, behavior: 'smooth' }
    return { top: 0 }
  },
})
