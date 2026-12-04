'use strict';
// Dados de demonstração extras (projeto acadêmico). Nomes, endereços e telefones são fictícios.
// Fotos: IDs do Pexels (licença gratuita); server.js monta as URLs.

// Barbeiros extras das 3 barbearias originais de BH: [nome, especialidades, bio, fotoPexels]
const ORIGINAL_EXTRA_BARBERS = {
  'regua-13':    [['Pedro Henrique', ['Degradê','Barba'], 'Degradê e barba alinhada na régua.', 12290655]],
  'classico-bh': [['Orlando Ferraz', ['Social','Clássico','Barba'], 'Navalha, tesoura e muita tradição.', 15349505]],
  'barber-lab':  [['Yuri Campos', ['Freestyle','Infantil'], 'Desenhos, freestyle e corte infantil.', 30692444]]
};

// Barbearias novas dentro de BH (bairros) e região metropolitana.
// barbers: [nome, especialidades, bio, fotoPexels]  |  works: [fotoPexels, título, estilo]
const SHOPS = [
  // ---- Belo Horizonte (bairros, mais perto do centro) ----
  { slug:'lourdes-barber-club', name:'Lourdes Barber Club', city:'Belo Horizonte', address:'Rua Pernambuco, 1.340 · Lourdes', zip:'30130-151', lat:-19.9330, lng:-43.9440, phone:'(31) 3292-1100', amb:['Premium','Moderno'], plan:'professional', featured:true, cover:4969842,
    desc:'Barbearia premium em Lourdes: degradê, barba terapia e visagismo.',
    barbers:[['Henrique Vasconcelos',['Degradê','Visagismo','Barba'],'Visagismo e degradê com acabamento premium.',1461661],['Gabriel Moura',['Social','Clássico'],'Cortes sociais na tesoura.',31052395]], works:[[7781852,'Social','Social']] },
  { slug:'santa-tereza-navalha', name:'Navalha de Santa Tereza', city:'Belo Horizonte', address:'Rua Mármore, 215 · Santa Tereza', zip:'31010-000', lat:-19.9155, lng:-43.9162, phone:'(31) 3467-2200', amb:['Clássico','Descontraído'], plan:'basic', featured:false, cover:12505400,
    desc:'Barbearia de bairro com cara de antigamente: navalha, toalha quente e cerveja gelada.',
    barbers:[['Wagner Teixeira',['Clássico','Barba','Social'],'Navalha e toalha quente.',34773505],['Rômulo Esteves',['Degradê','Americano'],'Degradê e americano.',38299222]], works:[[17086220,'Americano','Americano']] },
  { slug:'pampulha-cuts', name:'Pampulha Cuts', city:'Belo Horizonte', address:'Av. Otacílio Negrão de Lima, 4.800 · Pampulha', zip:'31365-450', lat:-19.8590, lng:-43.9670, phone:'(31) 3443-3300', amb:['Moderno','Street'], plan:'professional', featured:true, cover:4969838,
    desc:'Perto da Lagoa da Pampulha, com freestyle, degradê e corte infantil.',
    barbers:[['Leonardo Prates',['Freestyle','Degradê'],'Freestyle e desenhos.',31705700],['Caique Barbosa',['Infantil','Americano','Degradê'],'Corte infantil e americano.',10765194]], works:[[16637542,'Degradê','Degradê']] },
  { slug:'buritis-barber-house', name:'Buritis Barber House', city:'Belo Horizonte', address:'Rua Professor Ciro de Sá, 120 · Buritis', zip:'30575-000', lat:-19.9758, lng:-43.9604, phone:'(31) 3379-4400', amb:['Moderno','Tranquilo'], plan:'basic', featured:false, cover:3992850,
    desc:'Atendimento com hora marcada no Buritis, corte, barba e sobrancelha.',
    barbers:[['Eduardo Pacheco',['Social','Barba','Visagismo'],'Corte social e barba.',20504497],['Vitor Hugo Lins',['Degradê','Infantil'],'Degradê e infantil.',8499124]], works:[[27468018,'Degradê','Degradê']] },
  { slug:'padre-eustaquio-cortes', name:'Padre Eustáquio Cortes', city:'Belo Horizonte', address:'Av. Padre Eustáquio, 2.900 · Padre Eustáquio', zip:'30720-000', lat:-19.9100, lng:-43.9800, phone:'(31) 3414-5500', amb:['Descontraído','Street'], plan:'freemium', featured:false, cover:1895701,
    desc:'Corte rápido e barato na Padre Eustáquio, sem fila de espera.',
    barbers:[['Jean Carlos',['Degradê','Americano','Infantil'],'Rápido e caprichado.',38216749],['Alisson Brito',['Freestyle','Barba'],'Barba e freestyle.',28936285]], works:[[35563161,'Freestyle','Freestyle']] },
  { slug:'barreiro-barber-point', name:'Barreiro Barber Point', city:'Belo Horizonte', address:'Av. Afonso Vaz de Melo, 640 · Barreiro', zip:'30640-070', lat:-19.9753, lng:-44.0207, phone:'(31) 3384-6600', amb:['Descontraído','Moderno'], plan:'basic', featured:false, cover:20785318,
    desc:'Barbearia do Barreiro com cortes atuais e promoção de corte + barba.',
    barbers:[['Reginaldo Souza',['Social','Barba','Clássico'],'Social e barba.',2379004],['Cleiton Marques',['Degradê','Americano'],'Degradê e americano.',16769953]], works:[] },
  { slug:'venda-nova-barbearia', name:'Venda Nova Barbearia', city:'Belo Horizonte', address:'Rua Padre Pedro Pinto, 1.700 · Venda Nova', zip:'31510-000', lat:-19.8180, lng:-43.9500, phone:'(31) 3496-7700', amb:['Descontraído','Clássico'], plan:'freemium', featured:false, cover:9703068,
    desc:'Barbearia tradicional de Venda Nova, corte social, degradê e barba.',
    barbers:[['Márcio Andrade',['Social','Degradê','Barba'],'Corte social e degradê.',37070426],['Sidnei Rocha',['Infantil','Americano'],'Corte infantil.',7551297]], works:[] },
  { slug:'cidade-nova-barber-lab', name:'Cidade Nova Barber Lab', city:'Belo Horizonte', address:'Rua Itapecerica, 380 · Cidade Nova', zip:'31170-000', lat:-19.8950, lng:-43.9300, phone:'(31) 3481-8800', amb:['Moderno','Premium'], plan:'basic', featured:false, cover:3993296,
    desc:'Cortes modernos e barba desenhada, a 3 km do centro.',
    barbers:[['Douglas Pinheiro',['Degradê','Freestyle','Barba'],'Degradê, freestyle e barba.',19411915],['Matheus Aguiar',['Social','Visagismo'],'Social e visagismo.',38595050]], works:[] },
  { slug:'sion-gentlemans-barber', name:"Sion Gentleman's Barber", city:'Belo Horizonte', address:'Rua Haiti, 95 · Sion', zip:'30310-000', lat:-19.9500, lng:-43.9300, phone:'(31) 3223-9900', amb:['Premium','Clássico','Tranquilo'], plan:'professional', featured:true, cover:27405444,
    desc:'Barbearia clássica com bebidas, barba terapia e atendimento VIP.',
    barbers:[['Augusto Meireles',['Clássico','Social','Barba'],'Barba terapia e corte clássico.',18354862]], works:[] },
  { slug:'castelo-barber-shop', name:'Castelo Barber Shop', city:'Belo Horizonte', address:'Rua Manacás, 410 · Castelo', zip:'31330-000', lat:-19.8670, lng:-43.9900, phone:'(31) 3496-0100', amb:['Tranquilo','Moderno'], plan:'basic', featured:false, cover:8867166,
    desc:'Barbearia tranquila no Castelo, com corte, barba e acabamento.',
    barbers:[['Raimundo Veloso',['Social','Degradê','Barba'],'Corte e barba.',35495784]], works:[] }
];

// Barbeiros extras das barbearias da região metropolitana (criadas antes): [nome, especialidades, bio, fotoPexels]
const METRO_EXTRA_BARBERS = {
  'dom-corte-contagem':        [['Gustavo Lima',['Freestyle','Infantil'],'Freestyle e corte infantil.',33592745]],
  'navalha-de-ouro-betim':     [['Nelson Barros',['Social','Clássico','Barba'],'Navalha e tesoura há 30 anos.',27830893],['Paulo Sérgio',['Degradê','Americano'],'Degradê e americano.',31701219]],
  'vila-nova-barber-club':     [['Ricardo Tavares',['Social','Americano'],'Social e americano.',32236996]],
  'barbearia-sabara-velha':    [['Antônio Pereira',['Clássico','Barba'],'Barba clássica.',40248590],['Marcelo Duarte',['Degradê','Infantil'],'Degradê e infantil.',19433855]],
  'santa-luzia-cuts':          [['Kauê Santos',['Freestyle','Degradê'],'Freestyle e degradê.',20607373]],
  'neves-barber-shop':         [['Jefferson Silva',['Social','Barba'],'Social e barba.',24713303]],
  'ibirite-studio-barber':     [['Davi Rocha',['Degradê','Freestyle'],'Degradê e freestyle.',36712860]],
  'lagoa-santa-barber-house':  [['Samuel Ramos',['Barba','Visagismo'],'Barba e visagismo.',11800909]],
  'vespasiano-corte-fino':     [['Igor Martins',['Degradê','Americano'],'Degradê e americano.',6075675]],
  'caete-barbearia-1900':      [['Joaquim Alves',['Social','Barba'],'Social e barba.',39430050]],
  'pedro-leopoldo-barber-lab': [['Murilo Gomes',['Americano','Infantil'],'Americano e infantil.',1485994]],
  'brumadinho-barber-co':      [['Fábio Neri',['Degradê','Barba'],'Degradê e barba.',17164029]],
  'sete-lagoas-barber-point':  [['Anderson Couto',['Social','Clássico'],'Social e clássico.',30873919]]
};

// Opções de corte e serviço. Cada barbearia recebe as que combinam com as especialidades dos seus barbeiros.
// [nome, descrição, preço, minutos, estilos, especialidade que habilita ('*' = todas)]
const CATALOG = [
  ['Corte Degradê', 'Degradê completo com acabamento na navalha.', 45, 45, ['Degradê'], 'Degradê'],
  ['Degradê navalhado', 'Degradê na zero com contorno na navalha.', 52, 50, ['Degradê'], 'Degradê'],
  ['Corte Social', 'Corte clássico com tesoura e máquina.', 40, 40, ['Social'], 'Social'],
  ['Corte na tesoura', 'Corte inteiro na tesoura, com lavagem.', 55, 50, ['Social','Clássico'], 'Social'],
  ['Corte Americano', 'Laterais baixas e topo mais longo.', 42, 40, ['Americano'], 'Americano'],
  ['Freestyle com desenho', 'Corte moderno com desenho na lateral.', 60, 60, ['Freestyle','Degradê'], 'Freestyle'],
  ['Corte Infantil', 'Atendimento para crianças até 10 anos.', 35, 35, ['Infantil'], 'Infantil'],
  ['Corte clássico na navalha', 'Corte clássico finalizado na navalha.', 55, 50, ['Clássico','Social'], 'Clássico'],
  ['Barba completa', 'Barba aparada e alinhada.', 32, 30, ['Barba'], 'Barba'],
  ['Barba terapia', 'Toalha quente, óleo e massagem.', 55, 45, ['Barba'], 'Barba'],
  ['Consultoria de visagismo', 'Corte pensado para o formato do rosto.', 80, 60, ['Visagismo'], 'Visagismo'],
  ['Corte + Barba', 'Combo completo.', 65, 70, ['Barba','Social'], '*'],
  ['Acabamento / pezinho', 'Só o contorno, para manter o corte.', 15, 15, ['Acabamento'], '*'],
  ['Sobrancelha na navalha', 'Design de sobrancelha masculina.', 15, 15, ['Sobrancelha'], '*']
];

// Fotos de cortes prontos (Pexels) para completar o portfólio de cada barbearia: [fotoPexels, título, estilo]
const WORK_POOL = [
  [12074386, 'Degradê baixo', 'Degradê'], [37339534, 'Freestyle geométrico', 'Freestyle'], [39559325, 'Americano com barba', 'Americano'],
  [7781848, 'Social com risco', 'Social'], [7781852, 'Social e barba', 'Social'], [17086220, 'Corte moderno', 'Americano'],
  [16637542, 'Crespo curto', 'Degradê'], [27468018, 'Cacheado texturizado', 'Social'], [35563161, 'Topete desenhado', 'Freestyle'],
  [7956498, 'Degradê na nuca', 'Degradê'], [7956486, 'Corte curto', 'Social'], [11373111, 'Raspado com desenho', 'Freestyle'],
  [37339533, 'Freestyle na nuca', 'Freestyle'], [37339530, 'Undercut com desenho', 'Freestyle'], [37339531, 'Undercut geométrico', 'Freestyle'],
  [37339535, 'Undercut preto e branco', 'Freestyle'], [5337944, 'Social por trás', 'Social'], [16098668, 'Social de perfil', 'Social'],
  [12706272, 'Corte e barba', 'Social'], [1485993, 'Perfil com barba', 'Social'], [6487911, 'Degradê texturizado', 'Degradê'],
  [39559324, 'Fade com barba', 'Degradê']
];

module.exports = { ORIGINAL_EXTRA_BARBERS, SHOPS, METRO_EXTRA_BARBERS, CATALOG, WORK_POOL };
