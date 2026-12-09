import React, { useRef, useState } from 'react';
import { Camera, ImageOff, Loader2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SiteSettings } from '../types';
import { compressImageFile } from '../utils/imageUtils';

interface AdminPhotosTabProps {
  showStatus: (type: 'success' | 'error', text: string, durationMs?: number) => void;
}

interface PhotoSlot {
  id: string;
  label: string;
  src: string;
  replace: (dataUrl: string) => Promise<boolean>;
}

interface PhotoGroup {
  title: string;
  hint?: string;
  slots: PhotoSlot[];
}

const SETTINGS_PHOTOS: { key: keyof SiteSettings; label: string }[] = [
  { key: 'heroImage', label: 'Foto do topo (capa)' },
  { key: 'aboutImage', label: 'Seção Sobre' },
  { key: 'experiencesImage', label: 'Seção "Tudo sobre a Raposa"' },
  { key: 'planCardImage', label: 'Cartão "Planeje sua experiência"' },
  { key: 'qCardPasseioImage', label: 'Questionário: Passeio de barco' },
  { key: 'qCardHospedagemImage', label: 'Questionário: Hospedagem' },
  { key: 'qCardRestauranteImage', label: 'Questionário: Restaurante' },
  { key: 'qCardTudoImage', label: 'Questionário: Quero aproveitar tudo' },
];

const photoList = (item: { foto?: string; fotos?: string[] }): string[] => {
  if (Array.isArray(item.fotos) && item.fotos.length > 0) return item.fotos;
  return item.foto ? [item.foto] : [];
};

const replaceAt = (list: string[], index: number, value: string): string[] => {
  const next = [...list];
  if (index < next.length) next[index] = value;
  else next.push(value);
  return next;
};

export const AdminPhotosTab: React.FC<AdminPhotosTabProps> = ({ showStatus }) => {
  const {
    settings,
    updateSettings,
    experienceCategories,
    experienceItems,
    saveExperienceItem,
    gallery,
    saveItem,
  } = useApp();

  const [busyId, setBusyId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingSlotRef = useRef<PhotoSlot | null>(null);

  const groups: PhotoGroup[] = [
    {
      title: 'Páginas do site',
      slots: SETTINGS_PHOTOS.map(({ key, label }) => ({
        id: `settings-${String(key)}`,
        label,
        src: (settings[key] as string) || '',
        replace: (dataUrl) => updateSettings({ [key]: dataUrl } as Partial<SiteSettings>),
      })),
    },
    ...experienceCategories.map((category) => {
      const items = experienceItems.filter((item) => item.categoryId === category.id);
      return {
        title: `Experiências: ${category.title}`,
        hint: items.length === 0 ? 'Nenhuma experiência cadastrada nesta categoria.' : undefined,
        slots: items.flatMap((item) => {
          const fotos = photoList(item);
          const indexes = fotos.length > 0 ? fotos.map((_, i) => i) : [0];
          return indexes.map((i) => ({
            id: `exp-${item._id}-${i}`,
            label: indexes.length > 1 ? `${item.nome} (foto ${i + 1})` : item.nome,
            src: fotos[i] || '',
            replace: (dataUrl: string) => {
              const nextFotos = replaceAt(fotos, i, dataUrl);
              return saveExperienceItem({ ...item, fotos: nextFotos, foto: nextFotos[0] });
            },
          }));
        }),
      };
    }),
    {
      title: 'Galeria de fotos',
      hint: gallery.length === 0 ? 'A galeria está vazia.' : undefined,
      slots: gallery.map((item, i) => ({
        id: `gallery-${item._id}`,
        label: item.titulo || `Foto ${i + 1}`,
        src: item.foto || '',
        replace: (dataUrl) => saveItem('gallery', { ...item, foto: dataUrl }),
      })),
    },
  ];

  const pickFileFor = (slot: PhotoSlot) => {
    pendingSlotRef.current = slot;
    fileInputRef.current?.click();
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const slot = pendingSlotRef.current;
    pendingSlotRef.current = null;
    if (!file || !slot) return;

    setBusyId(slot.id);
    try {
      const dataUrl = await compressImageFile(file, { maxDimension: 1600, quality: 0.82 });
      const ok = await slot.replace(dataUrl);
      if (ok) showStatus('success', `Foto trocada: ${slot.label}`);
      else showStatus('error', 'Não foi possível salvar a foto. Tente uma imagem menor.');
    } catch {
      showStatus('error', 'Não foi possível processar esta imagem.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-8" data-testid="admin-photos-tab">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFile}
      />

      <div className="bg-[#1D373A] border border-[#2C4F53] rounded-2xl p-4 sm:p-5 text-[#F6F2E4]">
        <h2 className="font-serif text-xl font-bold">Fotos do site</h2>
        <p className="text-xs sm:text-sm text-[#F6F2E4]/75 mt-1">
          Todas as fotos em um só lugar. Clique em "Trocar foto", escolha a imagem e ela é salva na
          hora.
        </p>
      </div>

      {groups.map((group) => (
        <section key={group.title} className="space-y-3">
          <h3 className="font-serif text-lg font-bold text-[#F6F2E4]">{group.title}</h3>
          {group.hint && <p className="text-xs text-[#F6F2E4]/60">{group.hint}</p>}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {group.slots.map((slot) => {
              const isBusy = busyId === slot.id;
              return (
                <div
                  key={slot.id}
                  className="bg-[var(--card)] border border-[var(--line)] rounded-xl overflow-hidden flex flex-col min-w-0"
                >
                  <div className="aspect-[4/3] bg-[#e8e2d2] relative">
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 px-2 text-center text-[var(--ink)]/55 text-xs">
                      <ImageOff size={20} />
                      <span>{slot.src ? 'Foto com defeito, troque' : 'Sem foto'}</span>
                    </div>
                    {slot.src && (
                      <img
                        src={slot.src}
                        alt=""
                        loading="lazy"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                    )}
                    {isBusy && (
                      <div className="absolute inset-0 bg-black/45 flex items-center justify-center">
                        <Loader2 size={24} className="animate-spin text-white" />
                      </div>
                    )}
                  </div>
                  <div className="p-2.5 flex flex-col gap-2 flex-1">
                    <p className="text-xs font-semibold text-[var(--ink)] leading-snug break-words flex-1">
                      {slot.label}
                    </p>
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => pickFileFor(slot)}
                      className="w-full bg-[#44757A] hover:bg-[#31575B] disabled:opacity-50 text-[#F6F2E4] text-xs font-bold px-3 py-2 rounded-full inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Camera size={14} />
                      <span>{isBusy ? 'Salvando...' : 'Trocar foto'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
};
