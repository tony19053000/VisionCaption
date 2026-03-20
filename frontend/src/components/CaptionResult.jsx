import { useEffect, useState } from 'react'
import { getModeLabel } from '../lib/image.js'

function CaptionResult({ isLoading, errorState, result, selectedMode }) {
  const [actionFeedback, setActionFeedback] = useState('')

  useEffect(() => {
    setActionFeedback('')
  }, [result, errorState, isLoading])

  const resultModeLabel = getModeLabel(result?.mode || selectedMode)

  const handleCopy = async () => {
    if (!result?.caption || !navigator?.clipboard) return

    try {
      await navigator.clipboard.writeText(result.caption)
      setActionFeedback('Caption copied to clipboard.')
    } catch {
      setActionFeedback('Clipboard access was unavailable.')
    }
  }

  const handleShare = async () => {
    if (!result?.caption) return

    try {
      if (navigator?.share) {
        await navigator.share({
          title: 'VisionCaption result',
          text: result.caption,
        })
        setActionFeedback('Caption shared successfully.')
        return
      }

      if (navigator?.clipboard) {
        await navigator.clipboard.writeText(result.caption)
        setActionFeedback('Share unavailable. Caption copied instead.')
      }
    } catch {
      setActionFeedback('Share was cancelled or unavailable.')
    }
  }

  // Base card class
  const cardBaseClass = "bg-surface-container-lowest rounded-[2rem] p-10 shadow-[0_8px_32px_rgba(44,52,51,0.04)] min-h-[400px] flex flex-col justify-between relative overflow-hidden group"

  if (isLoading) {
    return (
      <div className={cardBaseClass}>
        <div className="absolute -top-24 -right-24 w-64 h-64 bg-primary-container/20 rounded-full blur-3xl animate-pulse"></div>
        <div className="relative z-10 flex flex-col items-center justify-center h-full space-y-4">
          <span className="material-symbols-outlined text-primary text-4xl animate-spin" data-icon="sync">sync</span>
          <h4 className="text-xl font-bold text-on-surface font-['Manrope']">Generating your caption</h4>
          <p className="text-sm text-on-surface-variant text-center">Analyzing the uploaded image and preparing the selected result format.</p>
        </div>
      </div>
    )
  }

  if (errorState) {
    return (
      <div className={`${cardBaseClass} ring-2 ring-error/20`}>
        <div className="absolute -top-24 -right-24 w-64 h-64 bg-error-container/20 rounded-full blur-3xl"></div>
        <div className="relative z-10 flex flex-col items-center justify-center h-full space-y-4">
          <span className="material-symbols-outlined text-error text-4xl" data-icon="error">error</span>
          <h4 className="text-xl font-bold text-error font-['Manrope']">{errorState.title || 'Caption request failed'}</h4>
          <p className="text-sm text-on-surface-variant text-center">{errorState.message}</p>
          {errorState.hint && <p className="text-sm text-on-surface-variant text-center">{errorState.hint}</p>}
        </div>
      </div>
    )
  }

  if (result) {
    return (
      <div className={cardBaseClass}>
        <div className="absolute -top-24 -right-24 w-64 h-64 bg-primary-container/20 rounded-full blur-3xl group-hover:bg-primary-container/30 transition-colors duration-500"></div>
        
        <div className="relative z-10">
          <div className="flex items-center gap-4 mb-10">
            <div className="w-10 h-10 rounded-xl bg-primary/5 flex items-center justify-center">
              <span className="material-symbols-outlined text-primary" data-icon="description">description</span>
            </div>
            <div>
              <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-on-surface-variant/50">Output Analysis</h3>
              <p className="text-sm font-semibold text-on-surface">{resultModeLabel}</p>
            </div>
          </div>
          
          <div className="space-y-6">
            <p className="text-2xl md:text-3xl font-bold leading-tight text-on-surface font-['Manrope']">
              {result.caption}
            </p>
            <div className="w-12 h-1 bg-primary/20 rounded-full"></div>
            {actionFeedback && <p className="text-sm text-primary font-medium">{actionFeedback}</p>}
          </div>
        </div>

        <div className="relative z-10 pt-12 flex items-center justify-between border-t border-on-surface/5 mt-auto">
          <div className="flex gap-6">
            <div className="flex flex-col">
              <span className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">Format</span>
              <span className="text-sm font-medium text-on-surface">{result.imageFormat || 'Unknown'}</span>
            </div>
            {result.confidence && (
              <div className="flex flex-col">
                 <span className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">Confidence</span>
                 <span className="text-sm font-medium text-on-surface">{result.confidence}</span>
              </div>
            )}
            <div className="flex flex-col hidden sm:flex">
              <span className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">Model</span>
              <span className="text-sm font-medium text-on-surface truncate max-w-[100px]">{result.model || 'BLIP'}</span>
            </div>
          </div>

          <div className="flex gap-2">
            <button 
              className="p-3 rounded-xl bg-surface-container hover:bg-surface-container-highest transition-colors active:scale-90"
              onClick={handleCopy}
              aria-label="Copy caption"
            >
              <span className="material-symbols-outlined text-on-surface-variant" data-icon="content_copy">content_copy</span>
            </button>
            <button 
              className="p-3 rounded-xl bg-surface-container hover:bg-surface-container-highest transition-colors active:scale-90"
              onClick={handleShare}
              aria-label="Share caption"
            >
              <span className="material-symbols-outlined text-on-surface-variant" data-icon="share">share</span>
            </button>
          </div>
        </div>
      </div>
    )
  }

  // Default empty state
  return (
    <div className={cardBaseClass}>
      <div className="relative z-10 flex flex-col items-center justify-center h-full space-y-4">
        <span className="material-symbols-outlined text-on-surface-variant/30 text-5xl" data-icon="image_search">image_search</span>
        <h4 className="text-xl font-bold text-on-surface-variant font-['Manrope']">No caption generated yet</h4>
        <p className="text-sm text-on-surface-variant/70 text-center max-w-sm">Select an image, choose a caption style, and run a request to see the generated text here.</p>
      </div>
    </div>
  )
}

export default CaptionResult
