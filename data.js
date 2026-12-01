/* =========================================================
   RAÍZES DA ILHA — CONTEÚDO DO SITE
   Edite este arquivo para trocar textos, preços, fotos e contatos.
   Fotos: coloque o arquivo na pasta /img e use "img/nome.jpg".
   ========================================================= */
window.SITE = {
  nome: 'Raízes da Ilha',
  local: 'Raposa — Maranhão, Brasil',
  whatsapp: '5598988001122', // DDI + DDD + número, só dígitos
  whatsappMsg: 'Olá! Gostaria de mais informações sobre o Raízes da Ilha.',
  email: 'contato@raizesdailha.com.br',
  redes: {
    instagram: 'https://instagram.com/raizesdailha',
    youtube: 'https://youtube.com/@raizesdailha',
    tiktok: 'https://tiktok.com/@raizesdailha',
  },
  avisoMare:
    'O horário do passeio depende da maré. Mande uma mensagem para informarmos os horários e dias disponíveis.',

  /* ---------- FOTOS PRINCIPAIS ---------- */
  imagens: {
    hero: 'img/hero.jpg',
    sobre: 'img/sobre.jpg',
    experiencias: 'img/por-do-sol.jpg',
    planeje: 'img/hero.jpg',
  },

  /* ---------- TEXTOS DAS SEÇÕES ---------- */
  textos: {
    heroBadge: 'Raízes da Ilha • Raposa – MA',
    heroTitulo: 'Raízes\nda Ilha',
    heroSub: 'Descubra a Raposa de um jeito único, conectando história, cultura e natureza.',
    heroBotao: 'Explore a Ilha',
    heroBotao2: 'Ver pacotes',
    navBotao: 'Reserve sua visita',

    sobreEyebrow: 'Sobre o projeto',
    sobreTitulo: 'Da proposta à página publicada',
    sobreTexto1: 'A Raízes da Ilha nasceu para valorizar o que há de mais autêntico na Raposa: sua história, seu povo e suas raízes.',
    sobreTexto2: 'Aqui, você encontra roteiros, cultura, gastronomia e muito mais, tudo pensado para te conectar com a essência da nossa ilha.',
    sobreSeloTitulo: 'Patrimônio & Natureza',
    sobreSeloTexto: 'Vivências autênticas pela cultura e pelas águas da ilha.',
    sobreBotao: 'Conheça mais',

    expEyebrow: 'O que você encontra',
    expTitulo: 'Tudo sobre\na Raposa em um só lugar.',
    expSub: 'Explore, descubra e viva a ilha com a gente. Toque numa categoria para ver mais.',

    pacotesEyebrow: 'Experiências completas',
    pacotesTitulo: 'Nossos pacotes',
    pacotesSub: 'Roteiros planejados para você viver o melhor da ilha com conforto, segurança e sabor.',

    passeioEyebrow: 'Passeio de barco',
    passeioTitulo: 'Descubra a ilha por outro ângulo.',
    passeioSelo: 'Embarcação segura & guiada',
    passeioBotao: 'Consultar maré e reservar',

    hospEyebrow: 'Hospedagem & conforto',
    hospTitulo: 'Seu refúgio na ilha.',
    hospSub: 'Desperte com o canto dos pássaros e adormeça com o som tranquilo das águas.',

    restEyebrow: 'Gastronomia maranhense',
    restBotao: 'Pedir ou reservar mesa',
    restNota: 'Preços e pratos do dia confirmados pelo WhatsApp do restaurante.',

    planEyebrow: 'Planeje sua experiência',
    planTitulo: 'Da ideia ao passeio perfeito',
    planSub: 'Siga alguns passos simples e comece sua jornada pela ilha.',
    passo1: 'Explore', passo1Texto: 'Conheça nossas opções de passeios',
    passo2: 'Escolha', passo2Texto: 'Reserve a experiência que mais combina com você',
    passo3: 'Viva', passo3Texto: 'Aproveite cada momento na Raposa!',
    planFrase: 'Mais que um destino,\numa conexão.',
    planBotao: 'Reserve agora',

    galEyebrow: 'Galeria de fotos',
    galTitulo: 'Momentos na ilha',
    depEyebrow: 'Depoimentos',
    depTitulo: 'Quem viveu, recomenda.',

    contatoEyebrow: 'Contato & localização',
    contatoTitulo: 'Vamos planejar sua viagem',
    contatoSub: 'Tiramos dúvidas, verificamos a maré e montamos o melhor roteiro para você e sua família.',
    contatoBotao: 'Enviar mensagem no WhatsApp',
    contatoBotao2: 'Montar meu roteiro',
    rodape: 'Todos os direitos reservados.',
  },

  /* ---------- O QUE VOCÊ ENCONTRA (categorias + itens) ---------- */
  experiencias: [
    {
      id: 'roteiros', titulo: 'Roteiros Turísticos', sub: 'Passeios imperdíveis', icone: 'camera', cor: 'cream',
      itens: [
        { nome: 'Passeios de barco', texto: 'Navegação pelos igarapés, manguezais e bancos de areia da Raposa, com marinheiro local.', foto: 'img/passeio-barco.jpg' },
      ],
    },
    {
      id: 'gastronomia', titulo: 'Gastronomia', sub: 'Sabores da nossa terra', icone: 'talheres', cor: 'rust',
      itens: [
        { nome: 'Sururu', texto: 'O marisco símbolo do Maranhão, preparado no capricho com temperos da região.', foto: 'img/sururu.jpg' },
        { nome: 'Peixes', texto: 'Peixe fresco do dia, grelhado ou frito, com arroz, pirão, farofa e vinagrete.', foto: 'img/moqueca.jpg' },
      ],
    },
    {
      id: 'cultura', titulo: 'Cultura', sub: 'Nossa história viva', icone: 'templo', cor: 'gold',
      itens: [
        { nome: 'Rendas de bilro', texto: 'A arte das rendeiras da Raposa, passada de geração em geração.', foto: 'img/rendas-de-bilro.jpg' },
      ],
    },
    {
      id: 'natureza', titulo: 'Natureza', sub: 'Belezas naturais únicas', icone: 'pin', cor: 'teal',
      itens: [
        { nome: 'Guará', texto: 'A revoada dos guarás-vermelhos colorindo o mangue no fim da tarde.', foto: 'img/guara.jpg' },
        { nome: 'Manguezal', texto: 'Labirintos de raízes, igarapés e uma das maiores riquezas ecológicas do litoral.', foto: 'img/manguezal.jpg' },
        { nome: 'Garça', texto: 'Garças-brancas pousadas nas margens, bem pertinho do barco.', foto: 'img/garca.jpg' },
        { nome: 'Macaco do mangue', texto: 'O macaco-prego que vive entre as árvores do manguezal.', foto: 'img/macaco-do-mangue.jpg' },
        { nome: 'Dunas', texto: 'Dunas e bancos de areia que surgem com a maré baixa.', foto: 'img/dunas.jpg' },
      ],
    },
  ],

  /* ---------- PACOTES ---------- */
  pacotes: [
    {
      nome: 'Pacote Raízes Completo',
      descricao: 'Passeio exclusivo de barco pelos canais do manguezal + 2 diárias em suíte rústica + experiência gastronômica completa.',
      duracao: '3 dias / 2 noites', pessoas: 'Até 4 pessoas', preco: 1450, promo: 1250, destaque: true,
      inclusos: ['Passeio de barco guiado pelos igarapés', 'Hospedagem à beira d’água com café da manhã', 'Almoço e jantar com frutos do mar frescos', 'Observação de guarás', 'Recepção com água de coco no píer'],
      foto: 'img/bangalo.jpg',
    },
    {
      nome: 'Vivência Caiçara & Pôr do Sol',
      descricao: 'Dia inteiro de navegação calma, banho em banco de areia, almoço típico e o espetáculo dos pássaros no entardecer.',
      duracao: '1 dia (09h às 18h)', pessoas: 'A partir de 2 pessoas', preco: 420, promo: 360,
      inclusos: ['Embarcação com marinheiro local', 'Parada no banco de areia', 'Almoço com peixe e pirão', 'Frutas e água a bordo', 'Revoada dos guarás-vermelhos'],
      foto: 'img/por-do-sol.jpg',
    },
    {
      nome: 'Imersão Ecológica & Fotográfica',
      descricao: 'Para observadores de aves, fotógrafos e quem busca silêncio e conexão profunda com o mangue.',
      duracao: '2 dias / 1 noite', pessoas: 'Individual ou casais', preco: 890, promo: null,
      inclusos: ['Saídas nos melhores horários de maré', 'Guia local especializado', 'Hospedagem com deck', 'Refeições artesanais'],
      foto: 'img/guara.jpg',
    },
  ],

  /* ---------- PASSEIO DE BARCO ---------- */
  passeio: {
    nome: 'Navegação pelos Igarapés e Manguezal',
    foto: 'img/passeio-barco.jpg',
    preco: 150,
    detalhes: [
      ['Duração', '3 a 4 horas de navegação'],
      ['Capacidade', 'Até 10 passageiros, com coletes'],
      ['Pontos', 'Túnel das Raízes, Ilha dos Guarás, Banco das Conchas e Encontro das Águas'],
      ['Horários', 'Manhã ou tarde — conforme a tábua de marés'],
    ],
    texto: 'Saída do píer, entrada pelos labirintos do mangue, parada para banho nas piscinas naturais e retorno acompanhando a maré. Motor silencioso que não assusta a fauna; oferecemos coletes, água e frutas.',
  },

  /* ---------- HOSPEDAGEM ---------- */
  hospedagem: [
    {
      nome: 'Bangalô Raízes do Mangue', capacidade: 'Casal ou até 3 pessoas', preco: 380,
      descricao: 'Construção em madeira sobre palafitas, varanda panorâmica, rede e vista direta para a maré.',
      comodidades: ['Cama queen', 'Ar-condicionado', 'Frigobar', 'Wi-Fi', 'Café da manhã'],
      foto: 'img/bangalo.jpg',
    },
    {
      nome: 'Suíte Refúgio das Águas', capacidade: 'Casal', preco: 320,
      descricao: 'Repouso tranquilo depois do passeio, com decoração rústica feita por artesãos da comunidade.',
      comodidades: ['Cama king', 'Ventilador de teto', 'Varanda privativa', 'Café na varanda'],
      foto: '',
    },
  ],

  /* ---------- RESTAURANTE ---------- */
  restaurante: {
    nome: 'Restaurante O Capote',
    descricao: 'Sabores tradicionais da Raposa: peixes frescos, mariscos, moquecas, camarões e pratos típicos servidos à beira da ilha.',
    foto: 'img/o-capote.jpg',
    endereco: 'Avenida Principal, nº 3, Raposa – MA',
    telefone: '(98) 98709-9003',
    whatsapp: '5598987099003',
    horarioTexto: 'Segunda a domingo, das 09h às 17h',
    abre: 9, fecha: 17, // horas (todos os dias)
    cardapio: [
      ['Entradas e petiscos', 'Para abrir o apetite à beira da maré.'],
      ['Peixes e mariscos', 'Com arroz branco, pirão, farofa e vinagrete.'],
      ['Moquecas', 'Leite de coco e temperos da região. Domingos e feriados sob encomenda.'],
      ['Camarões', 'Com arroz branco, pirão, farofa e vinagrete.'],
      ['Tortas', 'Tortas maranhenses preparadas na casa.'],
      ['Arroz e farofas', 'Porções tradicionais de frutos do mar.'],
      ['Peixes grelhados e fritos', 'Com arroz branco, pirão, farofa e vinagrete.'],
      ['Carnes e aves', 'Cortes selecionados e receitas regionais.'],
      ['Bebidas', 'Águas, sucos das frutas da terra e refrigerantes.'],
      ['Bebidas alcoólicas', 'Somente para maiores de 18 anos.'],
    ],
  },

  /* ---------- GALERIA ---------- */
  galeria: [
    { foto: 'img/passeio-barco.jpg', titulo: 'Passeios de barco nos igarapés' },
    { foto: 'img/rendas-de-bilro.jpg', titulo: 'Rendas de bilro da Raposa' },
    { foto: 'img/guara.jpg', titulo: 'Santuário dos guarás-vermelhos' },
    { foto: 'img/dunas.jpg', titulo: 'Dunas e bancos de areia' },
    { foto: 'img/manguezal.jpg', titulo: 'Manguezal da Raposa' },
    { foto: 'img/moqueca.jpg', titulo: 'Peixes e moquecas frescas' },
    { foto: 'img/sururu.jpg', titulo: 'Sururu das marisqueiras' },
    { foto: 'img/bangalo.jpg', titulo: 'Bangalô sobre as águas' },
    { foto: 'img/hero.jpg', titulo: 'Orla da ilha ao entardecer' },
  ],

  /* ---------- DEPOIMENTOS ---------- */
  depoimentos: [
    { nome: 'Mariana & Carlos', data: 'Fevereiro de 2026', texto: 'Uma das experiências mais autênticas que já vivemos! O silêncio nos canais do manguezal, a recepção acolhedora e aquela moqueca inesquecível.' },
    { nome: 'Rodrigo Fontes', data: 'Janeiro de 2026', texto: 'Sou fotógrafo de natureza e fiquei impressionado. O marinheiro conhecia cada curva dos igarapés e vimos bandos de guarás bem de perto.' },
    { nome: 'Fernanda Albuquerque', data: 'Novembro de 2025', texto: 'Dormir no bangalô ouvindo a maré é pura terapia. Atendimento caloroso em cada detalhe. Voltaremos com certeza!' },
  ],
};
