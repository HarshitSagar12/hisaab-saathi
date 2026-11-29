// Fictional customers of a fictional shop. No real people.
// days = days since last payment; lang = language the customer reads messages in;
// optIn = customer agreed at the counter to receive direct WhatsApp messages.
export const SHOP = {
  name: { hi: 'गुप्ता जनरल स्टोर', bho: 'गुप्ता जनरल स्टोर', awa: 'गुप्ता जनरल स्टोर', ur: 'گپتا جنرل اسٹور', en: 'Gupta General Store' },
  owner: { hi: 'सुनील', bho: 'सुनील', awa: 'सुनील', ur: 'سنیل', en: 'Sunil' },
  place: { hi: 'रामपुर कारखाना, देवरिया', bho: 'रामपुर कारखाना, देवरिया', awa: 'रामपुर कारखाना, देवरिया', ur: 'رام پور کارخانہ، دیوریا', en: 'Rampur Karkhana, Deoria' },
  upi: 'guptastore@upi'
};

export const CUSTOMERS = [
  { id: 'c1',  dev: 'रमेश यादव',     ur: 'رمیش یادو',     en: 'Ramesh Yadav',    g: 'm', lang: 'bho', bal: 2450, days: 42,  optIn: true,  match: ['रमेश यादव','रमेश','रमेसवा','ramesh yadav','ramesh','رمیش یادو','رمیش'] },
  { id: 'c2',  dev: 'सुनीता देवी',   ur: 'سنیتا دیوی',    en: 'Sunita Devi',     g: 'f', lang: 'bho', bal: 1200, days: 12,  optIn: true,  match: ['सुनीता देवी','सुनीता','sunita devi','sunita','سنیتا دیوی','سنیتا'] },
  { id: 'c3',  dev: 'मोहम्मद इरफ़ान', ur: 'محمد عرفان',    en: 'Mohammad Irfan',  short: { hi: 'इरफ़ान', bho: 'इरफ़ान', awa: 'इरफ़ान', ur: 'عرفان', en: 'Irfan' }, g: 'm', lang: 'ur',  bal: 3800, days: 67,  optIn: true,  match: ['मोहम्मद इरफ़ान','इरफ़ान','इरफान','irfan','mohammad irfan','محمد عرفان','عرفان'] },
  { id: 'c4',  dev: 'पप्पू गुप्ता',   ur: 'پپو گپتا',      en: 'Pappu Gupta',     g: 'm', lang: 'hi',  bal: 650,  days: 5,   optIn: false, match: ['पप्पू गुप्ता','पप्पू','pappu gupta','pappu','پپو گپتا','پپو'] },
  { id: 'c5',  dev: 'शांति देवी',    ur: 'شانتی دیوی',    en: 'Shanti Devi',     g: 'f', lang: 'awa', bal: 4200, days: 95,  optIn: false, match: ['शांति देवी','शांति','shanti devi','shanti','شانتی دیوی','شانتی'] },
  { id: 'c6',  dev: 'राजेश कुशवाहा', ur: 'راجیش کشواہا',  en: 'Rajesh Kushwaha', g: 'm', lang: 'bho', bal: 2900, days: 33,  optIn: true,  match: ['राजेश कुशवाहा','राजेश','rajesh kushwaha','rajesh','راجیش کشواہا','راجیش'] },
  { id: 'c7',  dev: 'अनीता चौहान',   ur: 'انیتا چوہان',   en: 'Anita Chauhan',   g: 'f', lang: 'hi',  bal: 1750, days: 18,  optIn: true,  match: ['अनीता चौहान','अनीता','anita chauhan','anita','انیتا چوہان','انیتا'] },
  { id: 'c8',  dev: 'सलीम अंसारी',   ur: 'سلیم انصاری',   en: 'Salim Ansari',    g: 'm', lang: 'ur',  bal: 5600, days: 71,  optIn: false, match: ['सलीम अंसारी','सलीम','salim ansari','salim','سلیم انصاری','سلیم'] },
  { id: 'c9',  dev: 'गुड्डू सिंह',    ur: 'گڈو سنگھ',      en: 'Guddu Singh',     g: 'm', lang: 'bho', bal: 3150, days: 26,  optIn: false, match: ['गुड्डू सिंह','गुड्डू','guddu singh','guddu','گڈو سنگھ','گڈو'] },
  { id: 'c10', dev: 'मीना प्रजापति', ur: 'مینا پرجاپتی',  en: 'Meena Prajapati', g: 'f', lang: 'awa', bal: 2300, days: 48,  optIn: true,  match: ['मीना प्रजापति','मीना','meena prajapati','meena','مینا پرجاپتی','مینا'] },
  { id: 'c11', dev: 'दिनेश निषाद',   ur: 'دنیش نشاد',     en: 'Dinesh Nishad',   g: 'm', lang: 'bho', bal: 6400, days: 110, optIn: false, match: ['दिनेश निषाद','दिनेश','dinesh nishad','dinesh','دنیش نشاد','دنیش'] },
  { id: 'c12', dev: 'रुख़साना बेगम', ur: 'رخسانہ بیگم',  en: 'Rukhsana Begum',  g: 'f', lang: 'ur',  bal: 3900, days: 61,  optIn: true,  match: ['रुख़साना बेगम','रुख़साना','रुखसाना','rukhsana begum','rukhsana','رخسانہ بیگم','رخسانہ'] }
];
