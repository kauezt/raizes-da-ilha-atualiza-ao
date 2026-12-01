import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { SiteSettings } from '../types';
import { compressImageFile } from '../utils/imageUtils';
import { resolveQuestionnaireCards } from '../utils/siteContent';
import {
  Anchor,
  Home,
  Utensils,
  Sparkles,
  Upload,
  Save,
  Check,
  Image as ImageIcon,
  Loader2,
  RotateCcw,
  MessageCircle,
  Sliders,
} from 'lucide-react';

interface AdminQuestionnaireTabProps {
  showStatus: (type: 'success' | 'error', text: string, durationMs?: number) => void;
  onCloseAdmin: () => void;
}

type CardKeyConfig = {
  id: 'passeio' | 'hospedagem' | 'restaurante' | 'tudo';
  badge: string;
  icon: React.ReactNode;
  titleKey: keyof SiteSettings;
  descKey: keyof SiteSettings;
  imageKey: keyof SiteSettings;
  defaultImageFallback: string;
};

export const AdminQuestionnaireTab: React.FC<AdminQuestionnaireTabProps> = ({
  showStatus,
  onCloseAdmin,
}) => {
  const { settings, tours, stays, dishes, updateSettings, getLastSaveError } = useApp();

  const [formData, setFormData] = useState<SiteSettings>({ ...settings });
  const [hasUnsaved, setHasUnsaved] = useState(false);
  const [processingCount, setProcessingCount] = useState(0);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!hasUnsaved) {
      setFormData({ ...settings });
    }
  }, [settings, hasUnsaved]);

  const updateField = <K extends keyof SiteSettings>(key: K, value: SiteSettings[K]) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
    setHasUnsaved(true);
  };

  const handleUploadImage = async (key: keyof SiteSettings, file: File) => {
    setProcessingCount((c) => c + 1);
    try {
      const compressed = await compressImageFile(file, {
        maxDimension: 1200,
        quality: 0.78,
        maxDataUrlLength: 150000,
      });
      updateField(key, compressed);
      showStatus('success', 'Imagem carregada! Clique em "Salvar Alterações" para gravar.');
    } catch {
      showStatus('error', 'Não foi possível processar esta imagem.');
    } finally {
      setProcessingCount((c) => Math.max(0, c - 1));
    }
  };

  const handleSave = async (andClose = false) => {
    if (processingCount > 0) {
      showStatus('error', 'Aguarde o processamento da imagem terminar antes de salvar.');
      return;
    }
    setIsSaving(true);
    try {
      const ok = await updateSettings(formData);
      if (ok) {
        setHasUnsaved(false);
        showStatus('success', 'Imagens e textos do questionário salvos com sucesso!');
        if (andClose) {
          onCloseAdmin();
        }
      } else {
        showStatus('error', getLastSaveError() || 'Não foi possível salvar as alterações.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const resolvedCards = resolveQuestionnaireCards(formData, tours, stays, dishes);

  const cardConfigs: CardKeyConfig[] = [
    {
      id: 'passeio',
      badge: 'Card 1 · Passeio de barco',
      icon: <Anchor size={16} />,
      titleKey: 'qCardPasseioTitle',
      descKey: 'qCardPasseioDesc',
      imageKey: 'qCardPasseioImage',
      defaultImageFallback: resolvedCards[0]?.imageUrl || '',
    },
    {
      id: 'hospedagem',
      badge: 'Card 2 · Hospedagem',
      icon: <Home size={16} />,
      titleKey: 'qCardHospedagemTitle',
      descKey: 'qCardHospedagemDesc',
      imageKey: 'qCardHospedagemImage',
      defaultImageFallback: resolvedCards[1]?.imageUrl || '',
    },
    {
      id: 'restaurante',
      badge: 'Card 3 · Restaurante',
      icon: <Utensils size={16} />,
      titleKey: 'qCardRestauranteTitle',
      descKey: 'qCardRestauranteDesc',
      imageKey: 'qCardRestauranteImage',
      defaultImageFallback: resolvedCards[2]?.imageUrl || '',
    },
    {
      id: 'tudo',
      badge: 'Card 4 · Pacote Completo',
      icon: <Sparkles size={16} />,
      titleKey: 'qCardTudoTitle',
      descKey: 'qCardTudoDesc',
      imageKey: 'qCardTudoImage',
      defaultImageFallback: resolvedCards[3]?.imageUrl || '',
    },
  ];

  const isBusy = processingCount > 0 || isSaving;

  const renderTextInput = (
    label: string,
    key: keyof SiteSettings,
    placeholder?: string,
    multiline = false
  ) => {
    const val = (formData[key] as string | undefined) ?? '';
    return (
      <div className="space-y-1.5">
        <label className="block text-xs font-semibold text-[var(--gm)] uppercase tracking-wide">
          {label}
        </label>
        {multiline ? (
          <textarea
            rows={2}
            placeholder={placeholder}
            value={val}
            onChange={(e) => updateField(key, e.target.value)}
            className="w-full bg-[var(--off)] border border-[var(--line)] rounded-xl p-3 text-sm text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--g)]"
          />
        ) : (
          <input
            type="text"
            placeholder={placeholder}
            value={val}
            onChange={(e) => updateField(key, e.target.value)}
            className="w-full bg-[var(--off)] border border-[var(--line)] rounded-xl px-3.5 py-2.5 text-sm text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--g)]"
          />
        )}
      </div>
    );
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        handleSave(false);
      }}
      className="space-y-6"
    >
      {/* Block 1: The 4 Questionnaire Package Cards */}
      <div className="bg-[var(--card)] border border-[var(--line)] rounded-3xl p-5 sm:p-8 shadow-xl space-y-6">
        <div className="border-b border-[var(--line)] pb-4">
          <h2 className="font-serif text-2xl text-[var(--g)] font-bold">
            Cards do Questionário: Imagens e Textos
          </h2>
          <p className="text-xs sm:text-sm text-[var(--ink)]/75 mt-1">
            Altere diretamente a foto, o título e a descrição de{' '}
            <strong>Passeio de barco</strong>, <strong>Hospedagem</strong>,{' '}
            <strong>Restaurante</strong> e <strong>Quero aproveitar tudo</strong>.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {cardConfigs.map((cfg) => {
            const explicitImage = (formData[cfg.imageKey] as string | undefined) ?? '';
            const previewUrl = explicitImage.trim() || cfg.defaultImageFallback;

            return (
              <div
                key={cfg.id}
                data-testid={`admin-qcard-${cfg.id}`}
                className="rounded-2xl border border-[var(--line)] bg-[var(--off)] p-4 sm:p-5 space-y-4 shadow-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wide px-3 py-1 rounded-full bg-[var(--g)] text-[#F6F2E4]">
                    {cfg.icon}
                    <span>{cfg.badge}</span>
                  </span>
                  {explicitImage && (
                    <button
                      type="button"
                      onClick={() => updateField(cfg.imageKey, '')}
                      className="text-[11px] font-semibold text-red-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw size={12} />
                      Remover foto
                    </button>
                  )}
                </div>

                {/* Image Preview + Upload + URL */}
                <div className="space-y-2.5">
                  <div className="relative h-40 rounded-xl overflow-hidden border border-[var(--line)] bg-white">
                    {previewUrl ? (
                      <img
                        src={previewUrl}
                        alt={(formData[cfg.titleKey] as string) || cfg.badge}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-[var(--ink)]/45 text-xs gap-1">
                        <ImageIcon size={24} />
                        <span>Sem imagem definida</span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <label className="cursor-pointer bg-[var(--sand)] hover:bg-[var(--line)] border border-[var(--line)] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors shrink-0">
                      <Upload size={14} />
                      <span>Enviar foto do dispositivo</span>
                      <input
                        type="file"
                        accept="image/*"
                        data-testid={`admin-qcard-${cfg.id}-file`}
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (file) {
                            handleUploadImage(cfg.imageKey, file);
                          }
                        }}
                      />
                    </label>

                    <input
                      type="text"
                      data-testid={`admin-qcard-${cfg.id}-url`}
                      placeholder="Ou cole o link da imagem (URL)"
                      value={explicitImage}
                      onChange={(e) => updateField(cfg.imageKey, e.target.value)}
                      className="flex-1 bg-white border border-[var(--line)] rounded-xl px-3 py-2 text-xs text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--g)]"
                    />
                  </div>
                </div>

                {/* Title & Description */}
                <div className="space-y-3">
                  <div className="space-y-1">
                    <label
                      htmlFor={`qcard-title-${cfg.id}`}
                      className="block text-xs font-semibold text-[var(--gm)] uppercase tracking-wide"
                    >
                      Título do card
                    </label>
                    <input
                      id={`qcard-title-${cfg.id}`}
                      data-testid={`admin-qcard-${cfg.id}-title`}
                      type="text"
                      value={(formData[cfg.titleKey] as string | undefined) ?? ''}
                      onChange={(e) => updateField(cfg.titleKey, e.target.value)}
                      className="w-full bg-white border border-[var(--line)] rounded-xl px-3.5 py-2 text-sm text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--g)]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor={`qcard-desc-${cfg.id}`}
                      className="block text-xs font-semibold text-[var(--gm)] uppercase tracking-wide"
                    >
                      Descrição do card
                    </label>
                    <textarea
                      id={`qcard-desc-${cfg.id}`}
                      data-testid={`admin-qcard-${cfg.id}-desc`}
                      rows={2}
                      value={(formData[cfg.descKey] as string | undefined) ?? ''}
                      onChange={(e) => updateField(cfg.descKey, e.target.value)}
                      className="w-full bg-white border border-[var(--line)] rounded-xl p-2.5 text-sm text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--g)]"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Block 2: Planeje sua Experiência Section Header + Side Card */}
      <div className="bg-[var(--card)] border border-[var(--line)] rounded-3xl p-5 sm:p-8 shadow-xl space-y-6">
        <div className="border-b border-[var(--line)] pb-4">
          <h3 className="font-serif text-xl sm:text-2xl text-[var(--g)] font-bold">
            Seção &ldquo;Planeje sua experiência&rdquo; e Card Lateral
          </h3>
          <p className="text-xs text-[var(--ink)]/70 mt-1">
            Edite o título principal, as etapas 01 / 02 / 03, a frase e a foto de fundo do card lateral.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {renderTextInput('Eyebrow superior', 'planEyebrow')}
          {renderTextInput('Título principal', 'planTitle')}
          <div className="md:col-span-2">
            {renderTextInput('Subtítulo', 'planSub', undefined, true)}
          </div>
          {renderTextInput('Passo 01 — Título', 'planStep1Title')}
          {renderTextInput('Passo 01 — Descrição', 'planStep1Desc')}
          {renderTextInput('Passo 02 — Título', 'planStep2Title')}
          {renderTextInput('Passo 02 — Descrição', 'planStep2Desc')}
          {renderTextInput('Passo 03 — Título', 'planStep3Title')}
          {renderTextInput('Passo 03 — Descrição', 'planStep3Desc')}
          {renderTextInput('Frase do Card Lateral', 'planCardPhrase', undefined, true)}
          {renderTextInput('Botão do Card Lateral', 'planCardCtaText')}

          <div className="md:col-span-2 space-y-2 p-4 rounded-2xl bg-[var(--off)] border border-[var(--line)]">
            <label className="block text-xs font-semibold text-[var(--gm)] uppercase tracking-wide">
              Imagem de fundo do Card Lateral (&ldquo;Mais que um destino...&rdquo;)
            </label>
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
              {(formData.planCardImage || formData.heroImage) && (
                <img
                  src={formData.planCardImage || formData.heroImage}
                  alt="Card lateral"
                  className="w-20 h-20 rounded-xl object-cover border border-[var(--line)] shrink-0"
                />
              )}
              <div className="flex-1 w-full space-y-2">
                <input
                  type="text"
                  placeholder="Link da imagem (URL)"
                  value={formData.planCardImage ?? ''}
                  onChange={(e) => updateField('planCardImage', e.target.value)}
                  className="w-full bg-white border border-[var(--line)] rounded-xl px-3 py-2 text-xs text-[var(--ink)]"
                />
                <div className="flex items-center gap-3">
                  <label className="cursor-pointer text-xs bg-[var(--sand)] hover:bg-[var(--line)] px-3 py-1.5 rounded-lg border border-[var(--line)] font-medium">
                    Enviar foto do dispositivo
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (file) handleUploadImage('planCardImage', file);
                      }}
                    />
                  </label>
                  {formData.planCardImage && (
                    <button
                      type="button"
                      onClick={() => updateField('planCardImage', '')}
                      className="text-xs text-red-600 hover:underline"
                    >
                      Remover
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Block 3: Every Single Text, Step Label, Notice, Placeholder & Button in Questionnaire */}
      <div className="bg-[var(--card)] border border-[var(--line)] rounded-3xl p-5 sm:p-8 shadow-xl space-y-6">
        <div className="border-b border-[var(--line)] pb-4 flex items-center gap-2.5">
          <Sliders size={20} className="text-[var(--g)]" />
          <div>
            <h3 className="font-serif text-xl sm:text-2xl text-[var(--g)] font-bold">
              Todos os Textos do Questionário (Etapas 1 a 5 e WhatsApp)
            </h3>
            <p className="text-xs text-[var(--ink)]/70">
              Personalize cada pergunta, aviso da maré, campo, botão e saudação do WhatsApp — até as vírgulas.
            </p>
          </div>
        </div>

        {/* Step Tab Names */}
        <div className="space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#B74C1E]">
            Nomes das 5 Etapas
          </h4>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {renderTextInput('Etapa 1', 'qStep1Tab')}
            {renderTextInput('Etapa 2', 'qStep2Tab')}
            {renderTextInput('Etapa 3', 'qStep3Tab')}
            {renderTextInput('Etapa 4', 'qStep4Tab')}
            {renderTextInput('Etapa 5', 'qStep5Tab')}
          </div>
        </div>

        {/* Step 1 Texts */}
        <div className="space-y-3 pt-4 border-t border-[var(--line)]">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#B74C1E]">
            Etapa 1 — Seleção de Serviços
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">{renderTextInput('Pergunta da Etapa 1', 'qStep1Title')}</div>
            <div className="md:col-span-2">
              {renderTextInput('Texto explicativo da Etapa 1', 'qStep1Sub', undefined, true)}
            </div>
            {renderTextInput('Botão de card não marcado', 'qCardChooseText')}
            {renderTextInput('Botão de card marcado', 'qCardSelectedText')}
            <div className="md:col-span-2">
              {renderTextInput('Texto quando nada selecionado', 'qEmptySelectionText')}
            </div>
          </div>
        </div>

        {/* Step 2 Texts */}
        <div className="space-y-3 pt-4 border-t border-[var(--line)]">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#B74C1E]">
            Etapa 2 — Pessoas
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">{renderTextInput('Pergunta da Etapa 2', 'qStep2Title')}</div>
            <div className="md:col-span-2">
              {renderTextInput('Texto explicativo da Etapa 2', 'qStep2Sub', undefined, true)}
            </div>
            {renderTextInput('Rótulo Adultos', 'qAdultsLabel')}
            {renderTextInput('Subtexto Adultos', 'qAdultsHint')}
            {renderTextInput('Rótulo Crianças', 'qChildrenLabel')}
            {renderTextInput('Subtexto Crianças', 'qChildrenHint')}
            <div className="md:col-span-2">
              {renderTextInput('Texto Resumo do Grupo', 'qGroupSummaryLabel')}
            </div>
          </div>
        </div>

        {/* Step 3 Texts */}
        <div className="space-y-3 pt-4 border-t border-[var(--line)]">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#B74C1E]">
            Etapa 3 — Datas, Aviso da Maré &amp; Hospedagem
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">{renderTextInput('Título da Etapa 3', 'qStep3Title')}</div>
            <div className="md:col-span-2">
              {renderTextInput('Texto explicativo da Etapa 3', 'qStep3Sub', undefined, true)}
            </div>
            {renderTextInput('Passeio: Pergunta da data', 'qTourDateLabel')}
            {renderTextInput('Passeio: Pergunta de observação', 'qTourNotesLabel')}
            <div className="md:col-span-2">
              {renderTextInput('Passeio: Aviso de Maré (destaque)', 'qTourTideNotice', undefined, true)}
            </div>
            <div className="md:col-span-2">
              {renderTextInput('Passeio: Exemplo (placeholder)', 'qTourNotesPlaceholder')}
            </div>
            {renderTextInput('Hospedagem: Pergunta de dias ou horas', 'qStayDurationLabel')}
            {renderTextInput('Hospedagem: Exemplo do campo', 'qStayDurationPlaceholder')}
            <div className="md:col-span-2">
              {renderTextInput('Hospedagem: Texto informativo sobre valores no WhatsApp', 'qStayDurationHelp', undefined, true)}
            </div>
            {renderTextInput('Hospedagem: Pergunta quantidade de hóspedes', 'qStayGuestsLabel')}
            {renderTextInput('Hospedagem: Subtexto hóspedes', 'qStayGuestsHelp')}
            {renderTextInput('Restaurante: Pergunta da data', 'qRestDateLabel')}
            {renderTextInput('Restaurante: Pergunta de observação', 'qRestNotesLabel')}
            <div className="md:col-span-2">
              {renderTextInput('Restaurante: Exemplo (placeholder)', 'qRestNotesPlaceholder')}
            </div>
            {renderTextInput('Observações adicionais: Rótulo', 'qAdditionalNotesLabel')}
            {renderTextInput('Observações adicionais: Exemplo', 'qAdditionalNotesPlaceholder')}
          </div>
        </div>

        {/* Step 4 & Step 5 & WhatsApp */}
        <div className="space-y-3 pt-4 border-t border-[var(--line)]">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#B74C1E] flex items-center gap-1.5">
            <MessageCircle size={14} />
            Etapa 4, Etapa 5, Botões &amp; Mensagem do WhatsApp
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">{renderTextInput('Etapa 4: Título', 'qStep4Title')}</div>
            <div className="md:col-span-2">
              {renderTextInput('Etapa 4: Subtítulo (com encaminhamento automático — use {numero})', 'qStep4SubAuto', undefined, true)}
            </div>
            <div className="md:col-span-2">
              {renderTextInput('Etapa 4: Subtítulo (encaminhamento manual)', 'qStep4SubManual', undefined, true)}
            </div>
            {renderTextInput('Campo Nome: Rótulo', 'qContactNameLabel')}
            {renderTextInput('Campo Nome: Exemplo', 'qContactNamePlaceholder')}
            {renderTextInput('Campo Telefone: Rótulo', 'qContactPhoneLabel')}
            {renderTextInput('Campo Telefone: Exemplo', 'qContactPhonePlaceholder')}
            <div className="md:col-span-2">
              {renderTextInput('Etapa 4: Nota sobre orçamento', 'qStep4InfoNote', undefined, true)}
            </div>
            <div className="md:col-span-2">{renderTextInput('Etapa 5: Título do Resumo', 'qStep5Title')}</div>
            <div className="md:col-span-2">
              {renderTextInput('Etapa 5: Subtítulo do Resumo', 'qStep5Sub', undefined, true)}
            </div>
            {renderTextInput('Etapa 5: Botão WhatsApp', 'qStep5CtaText')}
            {renderTextInput('Etapa 5: Texto abaixo do botão (use {numero})', 'qStep5Hint')}
            {renderTextInput('Botão Voltar', 'qBtnBackText')}
            {renderTextInput('Botão Avançar', 'qBtnNextText')}
            {renderTextInput('Botão Finalizar (Etapa 4 com WhatsApp)', 'qBtnFinishWhatsappText')}
            {renderTextInput('Botão Nova Simulação', 'qBtnResetText')}
            <div className="md:col-span-2">
              {renderTextInput('WhatsApp: Frase inicial da mensagem automática', 'qWhatsappGreeting', undefined, true)}
            </div>
            <div className="md:col-span-2">
              {renderTextInput('WhatsApp: Frase final da mensagem automática', 'qWhatsappOutro', undefined, true)}
            </div>
          </div>
        </div>

        {/* Sticky Bottom Save Bar */}
        <div className="sticky bottom-0 z-20 -mx-5 sm:-mx-8 -mb-5 sm:-mb-8 px-5 sm:px-8 py-4 bg-[var(--card)]/95 backdrop-blur-md border-t border-[var(--line)] rounded-b-3xl flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs">
            {hasUnsaved ? (
              <span className="text-amber-700 bg-amber-100 px-3 py-1 rounded-full font-semibold">
                Você tem alterações não salvas
              </span>
            ) : (
              <span className="text-emerald-700 bg-emerald-100 px-3 py-1 rounded-full font-semibold inline-flex items-center gap-1">
                <Check size={13} /> Tudo salvo
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={isBusy}
              className="btn-primary inline-flex items-center gap-2 px-6 py-2.5 rounded-full font-semibold text-xs sm:text-sm uppercase tracking-wider shadow-md disabled:opacity-60 cursor-pointer"
            >
              {isBusy ? <Loader2 size={17} className="animate-spin" /> : <Save size={17} />}
              {processingCount > 0
                ? 'Processando imagem...'
                : isSaving
                ? 'Salvando...'
                : 'Salvar Alterações'}
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleSave(true)}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full font-semibold text-xs sm:text-sm uppercase tracking-wider bg-[var(--g)] hover:bg-[var(--gd)] text-white shadow-md transition-colors disabled:opacity-60 cursor-pointer"
            >
              <Check size={17} />
              Salvar e Ver no Site
            </button>
          </div>
        </div>
      </div>
    </form>
  );
};
