import { defineAsyncComponent } from 'vue'
import finderIcon from '../assets/macos-x-finder.png'
import mailIcon from '../assets/macos-x-mail.png'
import sherlockIcon from '../assets/macos-x-search.png'
import addressBookIcon from '../assets/macos-x-address-book.png'
import appleIcon from '../assets/macos-x-logo.png'
import documentIcon from '../assets/icons/document.svg'
import preferencesIcon from '../assets/icons/preferences.svg'
import footprintsIcon from '../assets/icons/footprints.svg'
import loginIcon from '../assets/logo.png'
import toolboxIcon from '../assets/icons/toolbox.svg'
import labsIcon from '../assets/icons/labs.svg'
import newsIcon from '../assets/icons/news.svg'
import { t } from '../i18n'

// Every window on the desktop belongs to one of these applications. Translated
// names are getters so they follow the language wherever they are rendered.
export const apps = {
  finder: {
    name: 'Finder',
    icon: finderIcon,
    component: defineAsyncComponent(() => import('./Finder.vue')),
    size: { width: 900, height: 540 },
    instanceKey: props => (props.location === 'trash' ? 'finder:trash' : props.newWindow ? `finder:${props.newWindow}` : 'finder')
  },
  reader: {
    get name() { return t('apps.reader') },
    icon: documentIcon,
    component: defineAsyncComponent(() => import('./Reader.vue')),
    size: { width: 760, height: 620 },
    instanceKey: props => `reader:${props.slug}`
  },
  mail: {
    name: 'Mail',
    icon: mailIcon,
    component: defineAsyncComponent(() => import('./Mail.vue')),
    size: { width: 580, height: 460 }
  },
  sherlock: {
    name: 'Sherlock',
    icon: sherlockIcon,
    component: defineAsyncComponent(() => import('./Sherlock.vue')),
    size: { width: 640, height: 480 }
  },
  addressBook: {
    get name() { return t('apps.addressBook') },
    icon: addressBookIcon,
    component: defineAsyncComponent(() => import('./AddressBook.vue')),
    size: { width: 640, height: 400 }
  },
  footprints: {
    get name() { return t('apps.footprints') },
    icon: footprintsIcon,
    component: defineAsyncComponent(() => import('./Footprints.vue')),
    size: { width: 1020, height: 640 }
  },
  login: {
    get name() { return t('apps.login') },
    icon: loginIcon,
    component: defineAsyncComponent(() => import('./Login.vue')),
    size: { width: 380, height: 330 },
    resizable: false,
    dialog: true
  },
  // Calendar and time utilities; lunar-javascript only loads with this chunk
  toolbox: {
    get name() { return t('apps.toolbox') },
    icon: toolboxIcon,
    component: defineAsyncComponent(() => import('./Toolbox.vue')),
    size: { width: 860, height: 560 }
  },
  // AI news gathered twice a day by the Worker, with an archive and favourites
  news: {
    get name() { return t('apps.news') },
    icon: newsIcon,
    component: defineAsyncComponent(() => import('./News.vue')),
    size: { width: 1080, height: 680 }
  },
  // Launcher for the side projects that live on their own subdomains
  labs: {
    get name() { return t('apps.labs') },
    icon: labsIcon,
    component: defineAsyncComponent(() => import('./Labs.vue')),
    size: { width: 620, height: 420 }
  },
  preferences: {
    get name() { return t('apps.preferences') },
    icon: preferencesIcon,
    component: defineAsyncComponent(() => import('./Preferences.vue')),
    size: { width: 620, height: 440 },
    resizable: false
  },
  about: {
    get name() { return t('apps.about') },
    icon: appleIcon,
    component: defineAsyncComponent(() => import('./AboutThisMac.vue')),
    size: { width: 320, height: 380 },
    resizable: false,
    dialog: true
  }
}

// Order of the application icons in the Dock
export const dockApps = ['finder', 'mail', 'sherlock', 'addressBook', 'toolbox', 'labs', 'news', 'footprints', 'preferences']
