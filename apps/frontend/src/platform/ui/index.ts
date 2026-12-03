import 'vuetify/styles'
import { createVuetify } from 'vuetify'
import { aliases, mdi } from 'vuetify/iconsets/mdi-svg'

export const createUi = () =>
  createVuetify({
    icons: { defaultSet: 'mdi', aliases, sets: { mdi } },
    theme: {
      defaultTheme: 'workspace',
      themes: {
        workspace: {
          dark: false,
          colors: { primary: '#24665D', background: '#F5F7F6' },
        },
      },
    },
  })
