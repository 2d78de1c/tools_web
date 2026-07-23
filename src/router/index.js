import { createRouter, createWebHistory } from 'vue-router'

const TerminalRoute = {
  name: 'TerminalRoute',
  render: () => null
}

const toolRoutes = [
  ['/', 'Home'],
  ['/home', 'HomeAlias'],
  ['/hash-service', 'HashService'],
  ['/uuid-generator', 'UuidGenerator'],
  ['/base64', 'Base64Tool'],
  ['/json', 'JsonTool'],
  ['/password', 'PasswordGenerator']
]

const routes = toolRoutes.map(([path, name]) => ({
  path,
  name,
  component: TerminalRoute
}))

routes.push(
  {
    path: '/privacy',
    redirect: '/'
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/'
  }
)

export default createRouter({
  history: createWebHistory(),
  routes
})
