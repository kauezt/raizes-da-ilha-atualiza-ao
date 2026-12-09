import React from 'react';
import { useApp } from '../context/AppContext';
import brandIcon from '../assets/brand/logo-icone.png';

interface RootsLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  hideText?: boolean;
  tone?: 'light' | 'dark';
  stacked?: boolean;
}

export const RootsLogo: React.FC<RootsLogoProps> = ({
  className = '',
  size = 'md',
  hideText = false,
  tone = 'light',
  stacked = false,
}) => {
  const { settings } = useApp();

  const heightClass =
    size === 'sm'
      ? 'h-9 sm:h-11'
      : size === 'lg'
      ? 'h-12 sm:h-16'
      : 'h-10 sm:h-12';

  const textClass = stacked
    ? size === 'sm'
      ? 'text-base sm:text-lg'
      : size === 'lg'
      ? 'text-xl sm:text-2xl'
      : 'text-lg sm:text-[1.25rem]'
    : size === 'sm'
    ? 'text-lg sm:text-xl'
    : size === 'lg'
    ? 'text-xl sm:text-2xl'
    : 'text-lg sm:text-xl';

  const textColor = tone === 'light' ? 'text-[#F6F2E4]' : 'text-[#44757A]';

  const renderBrandName = () => {
    const rawName = (settings.name || 'Raízes da Ilha').trim();
    if (stacked && rawName.toLowerCase() === 'raízes da ilha') {
      return (
        <span
          className={`font-serif font-bold tracking-normal ${textColor} ${textClass} leading-[0.98] block`}
        >
          Raízes
          <br />
          da Ilha
        </span>
      );
    }
    return (
      <span
        className={`font-serif font-bold tracking-wide ${textColor} ${textClass} whitespace-nowrap truncate leading-tight`}
      >
        {rawName}
      </span>
    );
  };

  return (
    <div className={`flex items-center gap-2.5 sm:gap-3 min-w-0 max-w-full ${className}`}>
      <span
        className={`${heightClass} aspect-square shrink-0 rounded-full bg-[#F6F3E4] p-1 shadow-sm ring-1 ring-black/5 flex items-center justify-center transition-transform duration-300 hover:scale-105`}
      >
        <img src={brandIcon} alt="" aria-hidden="true" className="h-full w-full object-contain" />
      </span>
      {!hideText && renderBrandName()}
    </div>
  );
};
