function ModeSelector({ modes, selectedMode, disabled, onChange }) {
  return (
    <div className="space-y-4">
      <label className="text-xs font-bold uppercase tracking-widest text-on-surface-variant px-1">
        Generation Mode
      </label>
      <div
        className="grid grid-cols-3 gap-2 bg-surface-container-high p-1.5 rounded-2xl"
        role="radiogroup"
        aria-label="Caption style"
      >
        {modes.map((mode) => {
          const isSelected = selectedMode === mode.value
          const buttonClass = isSelected
            ? 'py-3 px-2 rounded-xl text-xs font-medium transition-all duration-200 bg-surface-container-lowest text-primary shadow-sm'
            : 'py-3 px-2 rounded-xl text-xs font-medium transition-all duration-200 text-on-surface-variant hover:bg-surface-container-lowest/50'

          return (
            <button
              key={mode.value}
              type="button"
              className={`${buttonClass} ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
              aria-pressed={isSelected}
              disabled={disabled}
              onClick={() => onChange(mode.value)}
            >
              {mode.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export default ModeSelector
