import { mount } from 'svelte'
import './app.css'
import App from './App.svelte'
import { RECEIPT_CSS } from './lib/printing/html.js'

// Receipt previews share the exact styles used for printing.
const receiptStyle = document.createElement('style')
receiptStyle.textContent = RECEIPT_CSS
document.head.appendChild(receiptStyle)

const app = mount(App, {
  target: document.getElementById('app'),
})

export default app
