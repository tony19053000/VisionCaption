import { useEffect, useState } from 'react'
import CaptionResult from './components/CaptionResult.jsx'
import FileDropzone from './components/FileDropzone.jsx'
import ModeSelector from './components/ModeSelector.jsx'
import { APP_NAME, captionModes } from './config.js'
import { requestCaption } from './lib/api.js'
import {
  formatFileSize,
  getModeLabel,
  imageFileToBase64,
  validateImageFile,
} from './lib/image.js'

function App() {
  const [selectedFile, setSelectedFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [selectedMode, setSelectedMode] = useState('short')
  const [captionResult, setCaptionResult] = useState(null)
  const [errorState, setErrorState] = useState(null)
  const [statusMessage, setStatusMessage] = useState('Upload a photo to generate a caption.')
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl)
      }
    }
  }, [previewUrl])

  const resetPreview = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl)
    }
  }

  const handleFileSelection = (file) => {
    const validationError = validateImageFile(file)
    if (validationError) {
      resetPreview()
      setSelectedFile(null)
      setPreviewUrl('')
      setCaptionResult(null)
      setErrorState({
        title: 'Image selection failed',
        message: validationError,
      })
      setStatusMessage('Choose a supported image before requesting a caption.')
      return
    }

    resetPreview()
    setSelectedFile(file)
    setPreviewUrl(URL.createObjectURL(file))
    setCaptionResult(null)
    setErrorState(null)
    setStatusMessage(`Ready to generate a ${getModeLabel(selectedMode).toLowerCase()}.`)
  }

  const handleRemoveImage = () => {
    resetPreview()
    setSelectedFile(null)
    setPreviewUrl('')
    setCaptionResult(null)
    setErrorState(null)
    setStatusMessage('Upload a photo to generate a caption.')
  }

  const handleGenerateCaption = async () => {
    if (!selectedFile) {
      setErrorState({
        title: 'Image required',
        message: 'Select an image before generating a caption.',
      })
      return
    }

    setIsSubmitting(true)
    setErrorState(null)
    setStatusMessage(`Generating a ${getModeLabel(selectedMode).toLowerCase()}... The first model load can take a while.`)

    try {
      const base64Image = await imageFileToBase64(selectedFile)
      const response = await requestCaption({
        image: base64Image,
        mode: selectedMode,
      })

      setCaptionResult({
        ...response,
        fileName: selectedFile.name,
        fileSizeLabel: formatFileSize(selectedFile.size),
      })
      setStatusMessage(`${getModeLabel(selectedMode)} ready.`)
    } catch (error) {
      setCaptionResult(null)
      setErrorState({
        title: getErrorTitle(error),
        message: error.message || 'Unable to generate a caption right now.',
        hint: error.hint,
        details: error.details,
      })
      setStatusMessage(getStatusMessage(error))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <>
      <header className="w-full top-0 sticky z-50 bg-[#f9f9f8] dark:bg-stone-950">
        <div className="flex items-center justify-center h-20 px-8 w-full max-w-7xl mx-auto">
          <div className="flex items-center justify-between w-full">
            <div className="text-2xl font-bold tracking-tighter text-[#2c3433] dark:text-stone-100 font-['Manrope']">
              {APP_NAME}
            </div>
            <div className="hidden md:flex items-center space-x-8">
              <a className="text-[#466557] dark:text-[#6fa08b] font-semibold transition-colors duration-200" href="#">Upload</a>
              <a className="text-[#586160] dark:text-stone-400 hover:bg-[#f1f4f3] dark:hover:bg-stone-800 transition-colors duration-200 px-3 py-1 rounded-lg" href="#">History</a>
              <a className="text-[#586160] dark:text-stone-400 hover:bg-[#f1f4f3] dark:hover:bg-stone-800 transition-colors duration-200 px-3 py-1 rounded-lg" href="#">Settings</a>
            </div>
            <div className="md:hidden">
              <span className="material-symbols-outlined text-on-surface-variant" data-icon="menu">menu</span>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-12 md:py-20">
        <div className="mb-12">
          <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight text-on-surface mb-2">VisionCaption Dashboard</h1>
          <p className="text-on-surface-variant max-w-xl">Transform your visual assets into high-quality textual descriptions with editorial precision.</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-5 space-y-8">
            <FileDropzone
              file={selectedFile}
              previewUrl={previewUrl}
              disabled={isSubmitting}
              onFileSelect={handleFileSelection}
              onRemove={handleRemoveImage}
            />

            <ModeSelector
              modes={captionModes}
              selectedMode={selectedMode}
              disabled={isSubmitting}
              onChange={setSelectedMode}
            />
          </div>

          <div className="lg:col-span-7 space-y-8">
            <div className="bg-surface-container-low rounded-3xl p-8">
              <button 
                type="button"
                className="w-full bg-primary text-on-primary py-5 rounded-2xl font-bold text-lg flex items-center justify-center gap-3 hover:bg-primary-dim active:scale-[0.98] transition-all duration-200 shadow-lg shadow-primary/10 disabled:opacity-50 disabled:cursor-not-allowed"
                onClick={handleGenerateCaption}
                disabled={!selectedFile || isSubmitting}
              >
                <span className="material-symbols-outlined" data-icon="auto_awesome" style={{fontVariationSettings: "'FILL' 1"}}>auto_awesome</span>
                {isSubmitting ? 'Generating...' : 'Generate Caption'}
              </button>
              
              <div className="mt-4 flex items-center justify-center gap-2 text-on-surface-variant/60">
                <span className="material-symbols-outlined text-sm" data-icon="info">info</span>
                <p className="text-xs font-medium">First run may take longer while models initialize.</p>
              </div>
              <div className="mt-2 text-center text-xs text-on-surface-variant mt-2" role="status">
                {statusMessage}
              </div>
            </div>

            <CaptionResult
              isLoading={isSubmitting}
              errorState={errorState}
              result={captionResult}
              selectedMode={selectedMode}
            />
          </div>
        </div>
      </main>

      <nav className="md:hidden fixed bottom-0 left-0 w-full z-50 flex justify-around items-center px-6 pb-6 pt-4 bg-white/70 dark:bg-stone-900/70 backdrop-blur-xl border-t border-[#466557]/10 shadow-[0_-8px_24px_rgba(44,52,51,0.06)] rounded-t-[2rem]">
        <button className="flex flex-col items-center justify-center bg-[#f1f4f3] dark:bg-stone-800 text-[#466557] dark:text-[#6fa08b] rounded-2xl p-3 active:scale-90 duration-200">
          <span className="material-symbols-outlined" data-icon="add_photo_alternate" style={{fontVariationSettings: "'FILL' 1"}}>add_photo_alternate</span>
          <span className="font-['Inter'] text-xs font-medium mt-1">Upload</span>
        </button>
        <button className="flex flex-col items-center justify-center text-[#586160] dark:text-stone-400 p-3 hover:opacity-80 transition-opacity active:scale-90 duration-200">
          <span className="material-symbols-outlined" data-icon="history">history</span>
          <span className="font-['Inter'] text-xs font-medium mt-1">History</span>
        </button>
        <button className="flex flex-col items-center justify-center text-[#586160] dark:text-stone-400 p-3 hover:opacity-80 transition-opacity active:scale-90 duration-200">
          <span className="material-symbols-outlined" data-icon="settings">settings</span>
          <span className="font-['Inter'] text-xs font-medium mt-1">Settings</span>
        </button>
      </nav>
    </>
  )
}

function getErrorTitle(error) {
  if (error.code === 'MODEL_LOADING') {
    return 'Model is still loading'
  }
  if (error.code === 'MODEL_LOAD_FAILED') {
    return 'Model load failed'
  }
  if (error.kind === 'timeout') {
    return 'Caption request timed out'
  }
  if (error.kind === 'network') {
    return 'Backend unreachable'
  }
  return 'Caption request failed'
}

function getStatusMessage(error) {
  if (error.code === 'MODEL_LOADING') {
    return 'Backend reachable. The BLIP model is still loading, so retry shortly.'
  }
  if (error.code === 'MODEL_LOAD_FAILED') {
    return 'Backend reachable, but the BLIP model failed to load.'
  }
  if (error.kind === 'timeout') {
    return 'The backend is reachable, but model startup took longer than the request timeout.'
  }
  if (error.kind === 'network') {
    return 'The frontend could not reach the backend service.'
  }
  return 'The caption request completed with a backend error.'
}

export default App
