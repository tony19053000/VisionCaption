import { MAX_CLIENT_FILE_SIZE_MB, captionModes } from '../config.js'

const SUPPORTED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const MAX_CLIENT_FILE_SIZE_BYTES = MAX_CLIENT_FILE_SIZE_MB * 1024 * 1024

export function validateImageFile(file) {
  if (!file) {
    return 'Choose an image file before continuing.'
  }

  if (!SUPPORTED_TYPES.includes(file.type)) {
    return 'Unsupported file type. Use JPG, PNG, WEBP, or GIF.'
  }

  if (file.size > MAX_CLIENT_FILE_SIZE_BYTES) {
    return `Image is too large. Keep uploads below ${MAX_CLIENT_FILE_SIZE_MB} MB.`
  }

  return ''
}

export function imageFileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()

    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : ''
      const base64Payload = result.split(',')[1]

      if (base64Payload) {
        resolve(base64Payload)
      } else {
        reject(new Error('Failed to read the selected image.'))
      }
    }

    reader.onerror = () => reject(new Error('Failed to read the selected image.'))
    reader.readAsDataURL(file)
  })
}

export function formatFileSize(size) {
  if (size < 1024) {
    return `${size} B`
  }

  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`
  }

  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

export function getModeLabel(modeValue) {
  return captionModes.find((mode) => mode.value === modeValue)?.label || 'Caption'
}
