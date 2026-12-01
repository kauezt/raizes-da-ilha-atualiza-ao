import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeHeroCta2Settings,
  resolveHeroInstagramUrl,
  resolveQuestionnaireCards,
  resolveServiceLabels,
  resolveStepTitles,
} from './siteContent';
import { buildWhatsAppMessage, INITIAL_QUESTIONNAIRE_DATA } from './questionnaire';

test('resolveQuestionnaireCards prefers explicit card images and texts over fallbacks', () => {
  const cards = resolveQuestionnaireCards(
    {
      qCardPasseioTitle: 'Passeio VIP de Lancha',
      qCardPasseioDesc: 'Saída exclusiva com guia.',
      qCardPasseioImage: 'https://example.com/passeio-novo.jpg',
      qCardHospedagemImage: 'https://example.com/hospedagem-nova.jpg',
      qCardRestauranteImage: 'https://example.com/restaurante-novo.jpg',
      qCardTudoTitle: 'Pacote Completo Ilha',
      qCardTudoDesc: 'Tudo incluso no seu dia.',
      qCardTudoImage: 'https://example.com/tudo-novo.jpg',
      tourImage: 'https://example.com/fallback-tour.jpg',
      aboutImage: 'https://example.com/fallback-about.jpg',
      heroImage: 'https://example.com/fallback-hero.jpg',
    },
    [{ _id: 't1', nome: 'Tour', duracao: '', roteiro: '', capacidade: '', pontos: '', horarios: '', info: '', preco: 100, foto: 'https://example.com/tour-arr.jpg', ordem: 1, ativo: true }],
    [{ _id: 's1', nome: 'Stay', descricao: '', capacidade: '', comodidades: '', preco: 200, info: '', foto: 'https://example.com/stay-arr.jpg', ordem: 1, ativo: true }],
    [{ _id: 'd1', nome: 'Dish', descricao: '', categoria: '', preco: 50, foto: 'https://example.com/dish-arr.jpg', ordem: 1, ativo: true }]
  );

  assert.equal(cards[0].title, 'Passeio VIP de Lancha');
  assert.equal(cards[0].description, 'Saída exclusiva com guia.');
  assert.equal(cards[0].imageUrl, 'https://example.com/passeio-novo.jpg');
  assert.equal(cards[1].imageUrl, 'https://example.com/hospedagem-nova.jpg');
  assert.equal(cards[2].imageUrl, 'https://example.com/restaurante-novo.jpg');
  assert.equal(cards[3].title, 'Pacote Completo Ilha');
  assert.equal(cards[3].imageUrl, 'https://example.com/tudo-novo.jpg');
});

test('resolveQuestionnaireCards falls back cleanly when explicit card images are cleared', () => {
  const cards = resolveQuestionnaireCards(
    {
      qCardPasseioImage: '',
      qCardTudoImage: '   ',
      tourImage: 'https://example.com/tour-default.jpg',
      aboutImage: 'https://example.com/about-default.jpg',
    },
    [],
    [],
    []
  );

  assert.equal(cards[0].imageUrl, 'https://example.com/tour-default.jpg');
  assert.equal(cards[3].imageUrl, 'https://example.com/about-default.jpg');
});

test('custom service labels and greeting propagate to WhatsApp message and step tabs', () => {
  const labels = resolveServiceLabels({
    qCardPasseioTitle: 'Passeio Ecológico',
    qCardHospedagemTitle: 'Pousada na Orla',
  });
  assert.equal(labels.passeio, 'Passeio Ecológico');
  assert.equal(labels.hospedagem, 'Pousada na Orla');
  assert.equal(labels.restaurante, 'Restaurante');

  const tabs = resolveStepTitles({ qStep1Tab: 'Serviços', qStep5Tab: 'Confirmar' });
  assert.deepEqual(tabs, ['Serviços', 'Pessoas', 'Detalhes', 'Contato', 'Confirmar']);

  const msg = buildWhatsAppMessage(
    {
      ...INITIAL_QUESTIONNAIRE_DATA,
      services: ['passeio'],
      contact: { name: 'João', phone: '' },
    },
    {
      serviceLabels: labels,
      greeting: 'Oi equipe, quero agendar na Raposa!',
      outro: 'Aguardo retorno.',
    }
  );
  assert.match(msg, /^Oi equipe, quero agendar na Raposa!/);
  assert.match(msg, /• Passeio Ecológico/);
  assert.match(msg, /Aguardo retorno\.$/);
});

test('resolveHeroInstagramUrl prefers custom heroCta2Link, ignores section anchors, and normalizes @handles', () => {
  assert.equal(
    resolveHeroInstagramUrl({
      heroCta2Link: 'https://instagram.com/meu_perfil',
      instagram: 'https://instagram.com/outro',
    }),
    'https://instagram.com/meu_perfil'
  );
  assert.equal(
    resolveHeroInstagramUrl({
      heroCta2Link: '#contato',
      instagram: '@raizes_raposa',
    }),
    'https://instagram.com/raizes_raposa'
  );
  assert.equal(resolveHeroInstagramUrl({}), 'https://instagram.com/raizesdailha');
});

test('normalizeHeroCta2Settings upgrades legacy "Fale conosco" and "Reserve sua visita" while keeping custom edits', () => {
  assert.equal(
    normalizeHeroCta2Settings({ heroCta2Text: 'Fale conosco', heroCta2Link: '#contato' }).heroCta2Text,
    'Veja nossa hospedagem e barcos'
  );
  assert.equal(
    normalizeHeroCta2Settings({ heroCta2Text: 'Fale conosco', heroCta2Link: '#contato' }).heroCta2Link,
    ''
  );
  assert.equal(
    normalizeHeroCta2Settings({ heroCta2Text: 'Reserve sua visita' }).heroCta2Text,
    'Veja nossa hospedagem e barcos'
  );
  assert.equal(
    normalizeHeroCta2Settings({ heroCta2Text: 'Veja nossa pousada e passeios' }).heroCta2Text,
    'Veja nossa pousada e passeios'
  );
});
