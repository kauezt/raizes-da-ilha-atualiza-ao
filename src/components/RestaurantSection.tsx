import React from 'react';
import { useApp } from '../context/AppContext';
import { SectionEditBadge } from './SectionEditBadge';
import { RestaurantStorefront } from './RestaurantStorefront';

export const RestaurantSection: React.FC = () => {
  const { settings } = useApp();

  return (
    <section
      id="restaurante"
      className="py-20 bg-[var(--sand)] text-[var(--ink)] relative border-t border-[var(--line)]"
    >
      <div className="max-w-[1180px] mx-auto px-4 sm:px-6">
        <div className="flex justify-end mb-4">
          <SectionEditBadge
            tab="digital-menus"
            label="Administrar Restaurante & Cardápio"
          />
        </div>

        <div className="text-center max-w-2xl mx-auto mb-10 space-y-2.5">
          <p className="eyebrow uppercase tracking-[0.2em] text-xs font-semibold text-[var(--gm)]">
            {settings.foodEyebrow || 'Gastronomia na Raposa'}
          </p>
          <h2 className="font-serif text-3xl sm:text-4xl md:text-5xl text-[var(--g)]">
            {settings.foodTitle || 'Restaurante & Cardápio Digital'}
          </h2>
          <p className="text-sm sm:text-base text-[var(--ink)]/80">
            {settings.foodSub ||
              'Confira o espaço do Restaurante O Capote com informações, imagens do cardápio e atendimento direto.'}
          </p>
        </div>

        <RestaurantStorefront variant="section" />
      </div>
    </section>
  );
};
