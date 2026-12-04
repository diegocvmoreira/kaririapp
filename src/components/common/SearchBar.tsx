import React from 'react';
import { Search, X, SlidersHorizontal } from 'lucide-react';

interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit?: (value: string) => void;
  placeholder?: string;
  onFilterClick?: () => void;
  hasActiveFilters?: boolean;
  autoFocus?: boolean;
  className?: string;
}

export const SearchBar: React.FC<SearchBarProps> = ({
  value,
  onChange,
  onSubmit,
  placeholder = 'Buscar restaurantes, eventos, pontos...',
  onFilterClick,
  hasActiveFilters = false,
  autoFocus = false,
  className = '',
}) => {
  const inputContent = (
    <>
      {onSubmit ? (
        <button
          type="submit"
          aria-label="Pesquisar"
          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-[#DE1F2A] transition"
        >
          <Search className="w-4 h-4" />
        </button>
      ) : (
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
      )}
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoFocus={autoFocus}
        enterKeyHint={onSubmit ? 'search' : undefined}
        className="w-full pl-10 pr-9 py-2.5 bg-white border border-gray-200 rounded-2xl text-xs sm:text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-[#DE1F2A] focus:ring-2 focus:ring-[#DE1F2A]/10 transition shadow-xs"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-0.5 rounded-full hover:bg-gray-100 transition"
          aria-label="Limpar busca"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </>
  );

  return (
    <div className={`relative flex items-center gap-2 ${className}`}>
      {onSubmit ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit(value);
          }}
          className="relative flex-1"
        >
          {inputContent}
        </form>
      ) : (
        <div className="relative flex-1">{inputContent}</div>
      )}

      {onFilterClick && (
        <button
          type="button"
          onClick={onFilterClick}
          className={`relative p-2.5 rounded-2xl border transition shadow-xs flex items-center justify-center shrink-0 ${
            hasActiveFilters
              ? 'bg-[#DE1F2A] text-white border-[#DE1F2A]'
              : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
          }`}
          aria-label="Filtros de pesquisa"
        >
          <SlidersHorizontal className="w-4 h-4" />
          {hasActiveFilters && (
            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-white rounded-full ring-2 ring-[#DE1F2A]" />
          )}
        </button>
      )}
    </div>
  );
};
