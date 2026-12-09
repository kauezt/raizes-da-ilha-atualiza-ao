import React from 'react';
import { Edit2 } from 'lucide-react';
import { useApp } from '../context/AppContext';

interface SectionEditBadgeProps {
  tab: string;
  item?: any;
  label?: string;
  className?: string;
}

export const SectionEditBadge: React.FC<SectionEditBadgeProps> = ({
  tab,
  item,
  label = 'Editar seção',
  className = '',
}) => {
  const { editMode, isCloudAdmin, isRestaurantAdmin, openAdminTo } = useApp();

  const canEditTab =
    tab === 'digital-menus' ? isCloudAdmin || isRestaurantAdmin : isCloudAdmin;

  if (!canEditTab || !editMode) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={() => openAdminTo(tab, item)}
      data-testid={`section-edit-badge-${tab}`}
      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#193033]/92 hover:bg-[#31575B] text-[#F6F2E4] border border-[#DE952F]/60 shadow-md text-[11px] font-bold tracking-wide transition-all duration-150 hover:scale-[1.03] cursor-pointer z-20 ${className}`}
    >
      <Edit2 size={12} className="text-[#DE952F]" />
      <span>{label}</span>
    </button>
  );
};
