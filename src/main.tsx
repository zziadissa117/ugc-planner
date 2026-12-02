import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider, createBrowserRouter } from 'react-router-dom'
import { registerSW } from 'virtual:pwa-register'

import { App } from './App'
import { DataProvider } from './data/DataProvider'
import './index.css'
import { installSprings } from './motion'
import { Campaign } from './screens/Campaign'
import { ArchivedCampaigns } from './screens/ArchivedCampaigns'
import { CampaignAnalytics } from './screens/CampaignAnalytics'
import { Start } from './screens/Start'
import { Campaigns } from './screens/Campaigns'
import { Coach, CoachStudent } from './screens/Coach'
import { EarningsHistory } from './screens/EarningsHistory'
import { Hooks } from './screens/Hooks'
import { Batch } from './screens/Batch'
import { Ideate } from './screens/Ideate'
import { Join } from './screens/Join'
import { NewCampaign } from './screens/NewCampaign'
import { NotFound } from './screens/NotFound'
import { Now } from './screens/Now'
import { ScreenError } from './screens/ScreenError'
import { Settings } from './screens/Settings'
import { Posting } from './screens/Posting'
import { Warmup } from './screens/Warmup'
import { AuthProvider } from './sync'

// Keeping an open copy up to date.
//
// The service worker already activates a new version the moment it is
// installed, but nothing told a page that was already open to pick it up, and
// nothing even looked for one: a browser only checks for a new service worker
// when a page is loaded. On a laptop the app sits in a tab for days, so it kept
// running whatever build it was opened with - "you did not do anything that I
// said" was a tab running the version from before the change. `autoUpdate`
// reloads the page when a new version takes over; this makes it look for one
// every minute and whenever he comes back to the tab.
registerSW({
  immediate: true,
  onRegistered(registration) {
    if (!registration) return
    const check = () => {
      // Offline, or the server unreachable: nothing to update to right now.
      registration.update().catch(() => undefined)
    }
    window.setInterval(check, 60_000)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') check()
    })
  },
})

// The planner, the teleprompter and the separate tick-off list are gone. All
// three existed to answer "what should tonight look like" - a question he
// never asked the app; he asked it for a target, a scoreboard and a way to
// record what actually went out. Posting lives at /post and nowhere else, so
// there is exactly one place that can say a thing was posted.
//
// Every screen carries its own error screen (ScreenError), so a screen that
// throws shows one plain sentence inside the shell - the bottom nav still
// works - instead of the router's developer page taking the whole window.
const screens = [
  { index: true, element: <Now /> },
  { path: 'start', element: <Start /> },
  { path: 'post', element: <Posting /> },
  { path: 'campaigns', element: <Campaigns /> },
  { path: 'campaigns/new', element: <NewCampaign /> },
  { path: 'campaigns/archived', element: <ArchivedCampaigns /> },
  { path: 'campaigns/:campaignId', element: <Campaign /> },
  { path: 'post/:campaignId/analytics', element: <CampaignAnalytics /> },
  { path: 'ideate', element: <Ideate /> },
  { path: 'coach', element: <Coach /> },
  { path: 'coach/:studentId', element: <CoachStudent /> },
  { path: 'hooks', element: <Hooks /> },
  { path: 'batch', element: <Batch /> },
  { path: 'warmup', element: <Warmup /> },
  { path: 'money/history', element: <EarningsHistory /> },
  { path: 'settings', element: <Settings /> },
  { path: 'join/:code', element: <Join /> },
  { path: '*', element: <NotFound /> },
]

const router = createBrowserRouter([
  {
    path: '/',
    element: <App />,
    errorElement: <ScreenError />,
    children: screens.map((screen) => ({ ...screen, errorElement: <ScreenError /> })),
  },
])

// Before the first paint, so the very first screen arrives on the spring.
installSprings()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DataProvider>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </DataProvider>
  </StrictMode>,
)
