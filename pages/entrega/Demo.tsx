// Demonstração da Entrega com fotos do portfólio. Só existe no ambiente de teste.
import React, { useState } from 'react';
import { Exposicao, Encerrada } from './Entrega';
import { DEMO } from './dados';

export default function Demo() {
  const [encerrada, setEncerrada] = useState(false);
  const controle = (
    <button className="ent-demo" onClick={() => setEncerrada(!encerrada)}>Protótipo · {encerrada ? 'voltar à galeria aberta' : 'ver com prazo vencido'}</button>
  );
  if (encerrada) return <main className="gal ent"><Encerrada fundo={DEMO.fotos[0].grande} />{controle}</main>;
  return <Exposicao d={DEMO} extra={controle} />;
}
