import { useConsulta } from '../../hooks/useConsulta.js';
import { Boton, Cargando, Encabezado, ErrorAviso, Tarjeta } from '../../components/UI.jsx';

export function ReporteOracle() {
  const consulta = useConsulta('/reportes/oracle');
  return (
    <>
      <Encabezado etiqueta="ORACLE · PL/SQL" titulo="Reporte de ventas">
        Ventas cobradas, procesadas por los packages y procedimientos de Oracle.
      </Encabezado>
      <Boton onClick={consulta.refrescar}>Actualizar reporte</Boton>
      <ErrorAviso mensaje={consulta.error} reintentar={consulta.refrescar} />
      {consulta.cargando ? (
        <Cargando />
      ) : (
        consulta.datos && (
          <Tarjeta>
            <p className="nota">Ventas nuevas sincronizadas: {consulta.datos.sincronizadas}</p>
            <pre style={{ overflowX: 'auto' }}>{consulta.datos.lineas.join('\n')}</pre>
          </Tarjeta>
        )
      )}
    </>
  );
}
