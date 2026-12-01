import React from 'react';
import { useApp } from '../context/AppContext';
import { MessageCircle } from 'lucide-react';

export const FloatingWhatsApp: React.FC = () => {
  const { getWhatsAppUrl, hasMobileCartBar } = useApp();

  return (
    <a
      href={getWhatsAppUrl('Olá! Estou no site Raízes da Ilha e gostaria de informações.')}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Falar pelo WhatsApp"
      className={`fixed right-5 ${
        hasMobileCartBar ? 'bottom-24 lg:bottom-5' : 'bottom-5'
      } z-40 bg-[#25d366] hover:bg-[#20ba5a] text-white w-12 h-12 rounded-full flex items-center justify-center shadow-lg shadow-black/25 transition-all duration-300 hover:scale-110 active:scale-95 group cursor-pointer`}
    >
      <MessageCircle size={24} className="fill-white/20" />
      <span className="sr-only">WhatsApp</span>
      <span className="absolute right-14 bg-[#31575B] text-[#f4efe3] text-xs px-3 py-1.5 rounded-lg whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none shadow-md hidden sm:block">
        Fale conosco no WhatsApp
      </span>
    </a>
  );
};

export const FloatingAdminButton: React.FC = () => {
  return null;
};
