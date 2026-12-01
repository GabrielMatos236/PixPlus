import { useId } from 'react'

// formas da logo, com as medidas do desenho original (2048x2048). o "Z" fica no meio
// cercado pelas linhas de labirinto (bronze). os vaos entre as listras sao
// transparentes, entao em fundo claro tem q por um fundo escuro atras
// cada string é um path svg (M = move, L = linha, Z = fecha a forma)
const FORMAS = {
  bronze:
    'M1647 1098 L1606 1098 L1604 1604 L1332 1603 L1334 1550 L1552 1550 L1552 1099 L1390 1098 L1350 1139 L1510 1141 L1509 1509 L1046 1509 L1044 1485 L1003 1485 L1001 1796 L305 1795 L304 1837 L1743 1837 L1743 1796 L1140 1794 L1142 1646 L1647 1646Z ' +
    'M1288 1550 L1288 1605 L1098 1605 L1099 1794 L1046 1796 L1044 1552Z ' +
    'M1003 397 L1003 535 L1044 535 L1044 397Z ' +
    'M400 394 L399 1043 L495 1045 L495 1550 L906 1550 L907 1740 L948 1741 L948 1509 L537 1508 L537 1045 L629 1045 L629 1049 L591 1086 L593 1144 L972 766 L715 766 L676 808 L865 808 L866 813 L676 1002 L441 1000 L441 437 L853 436 L853 395Z ' +
    'M304 307 L305 1742 L853 1741 L853 1605 L442 1603 L441 1098 L346 1097 L347 347 L907 349 L905 483 L495 483 L495 948 L656 949 L698 909 L537 906 L538 525 L948 525 L950 347 L1099 349 L1099 524 L1236 525 L1237 436 L1605 436 L1604 730 L1552 729 L1552 483 L1291 483 L1292 525 L1510 525 L1510 1001 L1418 1002 L1418 998 L1456 961 L1454 903 L1122 1235 L1371 1235 L1408 1194 L1228 1194 L1227 1189 L1372 1044 L1700 1044 L1701 1699 L1194 1700 L1194 1741 L1743 1741 L1742 306Z ' +
    'M347 1140 L400 1141 L400 1646 L810 1646 L810 1700 L346 1699Z ' +
    'M1554 758 L1606 760 L1606 949 L1700 949 L1699 1003 L1552 1001Z ' +
    'M1140 349 L1700 347 L1701 906 L1647 905 L1647 394 L1195 394 L1195 481 L1142 483Z',
  cobre: 'M853 564 L591 564 L591 826Z M1457 1203 L1205 1455 L1457 1455Z',
  zGrande: 'M1457 564 L905 564 L841 633 L1313 633 L591 1355 L591 1455 L1162 1455 L1233 1378 L770 1378 L1457 691Z',
  z7a: 'M1205 673 L802 673 L762 717 L1094 717 L591 1220 L591 1287Z',
  z7b: 'M1457 762 L886 1332 L1279 1332 L1318 1289 L993 1289 L1457 825Z',
  faixa: 'M591 1429 L1456 564 L1457 564 L1457 625 L627 1455 L591 1455Z',
}

// os degrades dourados da logo. recebe o id pra cada logo ter os seus e n misturar
function Degrades({ id }) {
  return (
    <>
      <linearGradient id={`${id}z`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="2048" y2="2048">
        <stop offset="0.37" stopColor="#F8DF9E" />
        <stop offset="0.394" stopColor="#F9E8AF" />
        <stop offset="0.417" stopColor="#F7DD93" />
        <stop offset="0.44" stopColor="#F4D076" />
        <stop offset="0.475" stopColor="#F8DF9A" />
        <stop offset="0.51" stopColor="#F9E3A3" />
        <stop offset="0.534" stopColor="#F0CC7F" />
        <stop offset="0.557" stopColor="#F7DB98" />
        <stop offset="0.581" stopColor="#FAE6AC" />
        <stop offset="0.604" stopColor="#F9E5A6" />
        <stop offset="0.627" stopColor="#F3D17B" />
      </linearGradient>
      <linearGradient id={`${id}a`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="2048" y2="2048">
        <stop offset="0.364" stopColor="#E4B85B" />
        <stop offset="0.389" stopColor="#F5D281" />
        <stop offset="0.414" stopColor="#F8E29F" />
        <stop offset="0.438" stopColor="#F3CC6D" />
        <stop offset="0.455" stopColor="#ECC161" />
      </linearGradient>
      <linearGradient id={`${id}b`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="2048" y2="2048">
        <stop offset="0.545" stopColor="#E7BB5C" />
        <stop offset="0.569" stopColor="#F7DD93" />
        <stop offset="0.593" stopColor="#F2CD72" />
        <stop offset="0.617" stopColor="#E0AD49" />
        <stop offset="0.633" stopColor="#CE9634" />
      </linearGradient>
      <linearGradient id={`${id}f`} gradientUnits="userSpaceOnUse" x1="591" y1="1460" x2="1460" y2="591">
        <stop offset="0" stopColor="#DCA53E" />
        <stop offset="0.26" stopColor="#C99839" />
        <stop offset="0.5" stopColor="#AE7E29" />
        <stop offset="0.64" stopColor="#8B631E" />
        <stop offset="0.81" stopColor="#583D12" />
        <stop offset="0.9" stopColor="#3A2A0F" />
        <stop offset="1" stopColor="#1F180E" />
      </linearGradient>
    </>
  )
}

function Formas({ id }) {
  return (
    <>
      <path d={FORMAS.bronze} fill="#65451B" fillRule="evenodd" />
      <path d={FORMAS.cobre} fill="#9B632D" />
      <path d={FORMAS.z7a} fill={`url(#${id}a)`} />
      <path d={FORMAS.z7b} fill={`url(#${id}b)`} />
      <path d={FORMAS.zGrande} fill={`url(#${id}z)`} />
      <path d={FORMAS.faixa} fill={`url(#${id}f)`} />
    </>
  )
}

// logo inteira com o labirinto. "animada" liga o brilho q passa na diagonal
// a cada 4,5s (a animação respeita o prefers-reduced-motion la no css)
export function LogoCompleta({ tamanho = 250, animada = false }) {
  // useId gera um id unico, ai cada logo na pagina tem os proprios ids de degrade sem colisão
  // o replace tira os ":" pq o url(#id) do svg n gosta deles
  const id = useId().replace(/:/g, '')
  return (
    <svg width={tamanho} height={tamanho} viewBox="204 252 1640 1640" fill="none" role="img" aria-label="Logo Zync">
      <defs>
        <Degrades id={id} />
        <linearGradient id={`${id}brilho`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFF6DC" stopOpacity="0" />
          <stop offset="0.43" stopColor="#FFF6DC" stopOpacity="0" />
          <stop offset="0.5" stopColor="#FFF6DC" stopOpacity="0.75" />
          <stop offset="0.57" stopColor="#FFF6DC" stopOpacity="0" />
          <stop offset="1" stopColor="#FFF6DC" stopOpacity="0" />
        </linearGradient>
        {/* o clipPath recorta o brilho no formato da logo, senao ele aparecia como um quadrado passando */}
        <clipPath id={`${id}clip`}>
          <path d={FORMAS.bronze} clipRule="evenodd" />
          <path d={FORMAS.cobre} />
          <path d={FORMAS.z7a} />
          <path d={FORMAS.z7b} />
          <path d={FORMAS.zGrande} />
        </clipPath>
      </defs>
      <Formas id={id} />
      {animada && (
        <g clipPath={`url(#${id}clip)`}>
          <rect className="zync-brilho" x="-625" y="-625" width="1700" height="1700" fill={`url(#${id}brilho)`} />
        </g>
      )}
    </svg>
  )
}

// icone do app, so o miolo da logo (o Z) numa moldura escura. usado na tela de login
// o viewBox recorta so a parte do meio do desenho original
export function LogoIcone({ tamanho = 76 }) {
  const id = useId().replace(/:/g, '')
  return (
    <div className="logo-icone">
      <svg width={tamanho} height={Math.round(tamanho * 891 / 866)} viewBox="591 564 866 891" fill="none" role="img" aria-label="Logo Zync">
        <defs><Degrades id={id} /></defs>
        <Formas id={id} />
      </svg>
    </div>
  )
}

// marca pequena, chapada sem degrade (Z + cantos cobre), pra ficar do lado do nome nos cabeçalhos
export function MarcaZ({ tamanho = 28 }) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="580 554 890 890" fill="none" aria-hidden="true">
      <path d={FORMAS.cobre} fill="#9B632D" />
      <path d={FORMAS.zGrande} fill="#F0CC7F" />
    </svg>
  )
}

// escreve "Zync" com o Z dourado (o span do Z pega a cor pelo css)
export function NomeZync({ tamanho = 30 }) {
  return (
    <span className="nome-zync" style={{ fontSize: tamanho }}>
      <span>Z</span>ync
    </span>
  )
}
