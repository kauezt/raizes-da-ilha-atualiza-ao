import React from 'react';
import { useApp } from '../context/AppContext';
import { Camera, Utensils, Landmark, MapPin, Plus } from 'lucide-react';
import { ExperienceCategory } from './ExperienceModal';
import {
  getCategoryItems,
  getExperienceCategoryConfig,
} from '../utils/experienceCategories';
import { SectionEditBadge } from './SectionEditBadge';

interface HighlightsSectionProps {
  onSelectCategory: (category: ExperienceCategory) => void;
}

export const HighlightsSection: React.FC<HighlightsSectionProps> = ({ onSelectCategory }) => {
  const {
    settings,
    experienceCategories,
    experienceItems,
    isCloudAdmin,
    openAdminTo,
  } = useApp();

  const roteirosMeta = getExperienceCategoryConfig(experienceCategories, 'roteiros');
  const gastronomiaMeta = getExperienceCategoryConfig(experienceCategories, 'gastronomia');
  const culturaMeta = getExperienceCategoryConfig(experienceCategories, 'cultura');
  const naturezaMeta = getExperienceCategoryConfig(experienceCategories, 'natureza');

  const pillars: Array<{
    id: ExperienceCategory;
    title: string;
    subtitle: string;
    count: number;
    icon: React.ReactNode;
    cardClass: string;
    iconClass: string;
    subClass: string;
    pillClass: string;
  }> = [
    {
      id: 'roteiros',
      title: roteirosMeta.title,
      subtitle: roteirosMeta.subtitle,
      count: getCategoryItems(experienceItems, 'roteiros', true).length,
      icon: <Camera size={24} strokeWidth={1.9} />,
      cardClass: 'bg-white text-[#1D373A] border border-[#44757A]/20',
      iconClass: 'text-[#44757A]',
      subClass: 'text-[#1D373A]/75',
      pillClass: 'bg-[#44757A]/12 text-[#1D373A]',
    },
    {
      id: 'gastronomia',
      title: gastronomiaMeta.title,
      subtitle: gastronomiaMeta.subtitle,
      count: getCategoryItems(experienceItems, 'gastronomia', true).length,
      icon: <Utensils size={24} strokeWidth={1.9} />,
      cardClass: 'bg-[#B74C1E] text-[#F6F2E4]',
      iconClass: 'text-[#F6F2E4]',
      subClass: 'text-[#F6F2E4]/90',
      pillClass: 'bg-black/20 text-[#F6F2E4]',
    },
    {
      id: 'cultura',
      title: culturaMeta.title,
      subtitle: culturaMeta.subtitle,
      count: getCategoryItems(experienceItems, 'cultura', true).length,
      icon: <Landmark size={24} strokeWidth={1.9} />,
      cardClass: 'bg-[#DE952F] text-[#172B2D]',
      iconClass: 'text-[#172B2D]',
      subClass: 'text-[#172B2D]/85',
      pillClass: 'bg-[#172B2D]/12 text-[#172B2D]',
    },
    {
      id: 'natureza',
      title: naturezaMeta.title,
      subtitle: naturezaMeta.subtitle,
      count: getCategoryItems(experienceItems, 'natureza', true).length,
      icon: <MapPin size={24} strokeWidth={1.9} />,
      cardClass: 'bg-[#32532E] text-[#F6F2E4]',
      iconClass: 'text-[#F6F2E4]',
      subClass: 'text-[#F6F2E4]/90',
      pillClass: 'bg-black/20 text-[#F6F2E4]',
    },
  ];

  return (
    <section
      id="experiencias"
      className="py-12 sm:py-16 bg-[#F6F2E4] text-[#1C3437] border-t border-[#44757A]/15 relative"
    >
      <div className="max-w-[1180px] mx-auto px-5 sm:px-6 relative z-10">
        {(isCloudAdmin) && (
          <div className="flex flex-wrap justify-end gap-2 mb-4">
            <SectionEditBadge tab="settings" label="Editar Textos & Foto" />
            <SectionEditBadge tab="categories" label="Editar Categorias" />
            <button
              type="button"
              data-testid="highlights-admin-categories-btn"
              onClick={() => openAdminTo('categories')}
              className="inline-flex items-center gap-1.5 bg-[#DE952F] hover:bg-[#e5a344] text-[#172B2D] text-xs font-bold px-3.5 py-1.5 rounded-full shadow-lg transition-all cursor-pointer uppercase tracking-wider"
            >
              <Plus size={13} />
              <span>Adicionar Imagens &amp; Nomes</span>
            </button>
          </div>
        )}

        {/* Heading Area */}
        <div className="max-w-2xl space-y-3 mb-7 sm:mb-9">
          <div className="flex items-center gap-3">
            <span className="w-7 h-0.5 bg-[#B74C1E] rounded-full" />
            <p className="uppercase tracking-[0.2em] text-xs font-bold text-[#B74C1E]">
              {settings.experiencesEyebrow || 'O que você encontra'}
            </p>
          </div>

          <h2 className="font-serif text-3xl sm:text-4xl lg:text-[2.85rem] font-bold text-[#1C3437] leading-[1.08] whitespace-pre-line">
            {settings.experiencesTitle || 'Tudo sobre\na Raposa em um só lugar.'}
          </h2>

          <p className="text-sm sm:text-base text-[#1C3437]/75 max-w-md">
            {settings.experiencesSub || 'Explore, descubra e viva a ilha com a gente.'}
          </p>
        </div>

        {/* 4 Vivid Colored Feature Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 relative z-20">
          {pillars.map((pillar) => (
            <button
              key={pillar.id}
              type="button"
              data-testid={`highlight-card-${pillar.id}`}
              onClick={() => onSelectCategory(pillar.id)}
              className={`${pillar.cardClass} rounded-2xl p-6 sm:p-7 min-h-[156px] flex flex-col items-center text-center justify-center gap-2 shadow-lg shadow-black/10 transition-all duration-300 hover:-translate-y-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE952F]`}
            >
              <div className={`${pillar.iconClass} mb-1`}>{pillar.icon}</div>
              <h3 className="font-serif text-xl sm:text-2xl font-bold leading-tight">
                {pillar.title}
              </h3>
              <p className={`text-xs sm:text-sm font-medium ${pillar.subClass}`}>
                {pillar.subtitle}
              </p>
              <span
                className={`mt-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full ${pillar.pillClass} tabular-nums`}
              >
                {pillar.count === 1 ? '1 opção' : `${pillar.count} opções`}
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};
