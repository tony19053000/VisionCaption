import { useRef, useState } from 'react'
import { formatFileSize } from '../lib/image.js'

function FileDropzone({ file, previewUrl, disabled, onFileSelect, onRemove }) {
  const inputRef = useRef(null)
  const [isDragging, setIsDragging] = useState(false)

  const openPicker = () => {
    if (!disabled) {
      inputRef.current?.click()
    }
  }

  const handleInputChange = (event) => {
    const nextFile = event.target.files?.[0]
    if (nextFile) {
      onFileSelect(nextFile)
    }
    event.target.value = ''
  }

  const handleDrop = (event) => {
    event.preventDefault()
    setIsDragging(false)

    if (disabled) {
      return
    }

    const nextFile = event.dataTransfer.files?.[0]
    if (nextFile) {
      onFileSelect(nextFile)
    }
  }

  // Hidden file input
  const fileInput = (
    <input
      ref={inputRef}
      className="hidden"
      type="file"
      accept="image/jpeg,image/png,image/webp,image/gif"
      onChange={handleInputChange}
    />
  )

  if (file && previewUrl) {
    // Preview Area
    return (
      <div className="bg-surface-container-lowest rounded-3xl p-4 shadow-sm overflow-hidden flex flex-col gap-4">
        {fileInput}
        <div className="relative group aspect-video rounded-2xl overflow-hidden bg-surface-container">
          <img
            className="w-full h-full object-cover"
            src={previewUrl}
            alt="Selected preview"
          />
          <button
            type="button"
            className="absolute top-4 right-4 bg-white/80 backdrop-blur-md p-2 rounded-full text-error hover:bg-error hover:text-white transition-all duration-200 shadow-lg active:scale-95"
            onClick={onRemove}
            disabled={disabled}
            aria-label="Remove selected image"
          >
            <span className="material-symbols-outlined" data-icon="delete">delete</span>
          </button>
        </div>
        <div className="px-2 flex items-center justify-between">
          <div className="flex flex-col">
            <span className="text-sm font-semibold text-on-surface truncate max-w-[200px]">{file.name}</span>
            <span className="text-xs text-on-surface-variant">
              {formatFileSize(file.size)}
            </span>
          </div>
          <span className="px-2 py-1 bg-primary-container text-on-primary-container text-[10px] font-bold uppercase tracking-widest rounded">Ready</span>
        </div>
      </div>
    )
  }

  // Upload Zone
  return (
    <>
      {fileInput}
      <div
        className={`bg-surface-container-low rounded-3xl p-8 flex flex-col items-center justify-center border-2 border-dashed transition-all duration-300 group cursor-pointer aspect-square max-h-[400px] ${
          isDragging ? 'border-primary/50 bg-surface-container-high' : 'border-outline-variant/20 hover:border-primary/30'
        } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
        onClick={openPicker}
        onDragOver={(event) => {
          event.preventDefault()
          if (!disabled) {
            setIsDragging(true)
          }
        }}
        onDragLeave={(event) => {
          event.preventDefault()
          setIsDragging(false)
        }}
        onDrop={handleDrop}
      >
        <div className="w-16 h-16 bg-surface-container-lowest rounded-full flex items-center justify-center mb-6 group-hover:scale-110 transition-transform duration-300 shadow-sm">
          <span className="material-symbols-outlined text-primary text-3xl" data-icon="add_photo_alternate">add_photo_alternate</span>
        </div>
        <div className="text-center">
          <p className="text-lg font-semibold text-on-surface mb-1">Select an image to analyze</p>
          <p className="text-sm text-on-surface-variant">Drag and drop or click to browse</p>
        </div>
      </div>
    </>
  )
}

export default FileDropzone
