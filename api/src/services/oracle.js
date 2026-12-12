import oracledb from 'oracledb';
import { mongoDb } from '../config/databases.js';
import { ErrorHttp } from '../middlewares/errores.js';

const conectar = () => oracledb.getConnection({
  user: process.env.ORACLE_USER,
  password: process.env.ORACLE_PASSWORD,
  connectString: process.env.ORACLE_CONNECT,
});

// MongoDB es la fuente de verdad. Solo se copian ventas cobradas, que ya no cambian.
async function sincronizar(conexion) {
  const db = mongoDb;
  const ventas = await db.collection('pedidos').find({ estado_pago: 'COBRADA' }).sort({ id_venta: 1 }).toArray();
  let nuevas = 0;
  for (const v of ventas) {
    const r = await conexion.execute('BEGIN :n := PkgSync.ExisteVenta(:id); END;',
      { id: v.id_venta, n: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER } });
    if (r.outBinds.n) continue;
    try {
      const id = v.repartidor?.id_empleado ?? v.id_empleado;
      const empleado = await db.collection('empleados').findOne({ id_empleado: id });
      await conexion.execute(
        'BEGIN PkgSync.RegistrarCabecera(:venta, :fecha, :empleado, :nombre, :subtotal, :descuento, :total); END;',
        { venta: v.id_venta, fecha: v.fecha_cobro || v.creado_en, empleado: id,
          nombre: empleado?.nombre || `Empleado ${id}`,
          subtotal: v.subtotal, descuento: v.descuento, total: v.total });
      for (const i of v.items) {
        const p = await db.collection('catalogo').findOne({ id_producto: i.id_producto });
        await conexion.execute(
          `BEGIN PkgSync.RegistrarDetalle(:venta, :producto, :nombre, :descripcion, :peso, :lista, :stock,
             :cantidad, :precio, :subtotal, :descuento, :total); END;`,
          { venta: v.id_venta, producto: i.id_producto, nombre: p?.nombre || i.nombre,
            descripcion: p?.descripcion || i.nombre, peso: Number(p?.atributos?.peso_kg) || 0,
            lista: p?.precio || i.precio_unitario, stock: p?.stock || 0, cantidad: i.cantidad,
            precio: i.precio_unitario, subtotal: i.subtotal, descuento: i.descuento, total: i.total });
      }
      await conexion.commit();
      nuevas++;
    } catch (error) {
      await conexion.rollback();
      throw error;
    }
  }
  return nuevas;
}

// Reutiliza los programas PL/SQL y lee lo que escriben con DBMS_OUTPUT.
async function leerReporte(conexion) {
  await conexion.execute('BEGIN DBMS_OUTPUT.ENABLE(NULL); END;');
  await conexion.execute(`BEGIN
    PkgReportes.VentasPorTienda;
    PkgReportes.TopProductos;
    ResumenHoy;
    FOR e IN (SELECT id_empleado FROM Empleado ORDER BY id_empleado) LOOP
      ResumenEmpleado(e.id_empleado);
    END LOOP;
    FOR p IN (SELECT nombre FROM Productos ORDER BY id_producto) LOOP
      AnalizarVentaMayorista(p.nombre);
    END LOOP;
  END;`);
  const lineas = [];
  for (;;) {
    const { outBinds } = await conexion.execute('BEGIN DBMS_OUTPUT.GET_LINE(:linea, :estado); END;', {
      linea: { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: 32767 },
      estado: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
    });
    if (outBinds.estado) return lineas;
    lineas.push(outBinds.linea || '');
  }
}

async function generar() {
  let conexion;
  try {
    conexion = await conectar();
    const sincronizadas = await sincronizar(conexion);
    return { sincronizadas, lineas: await leerReporte(conexion) };
  } catch (error) {
    console.error('Error Oracle:', error.code || error.message);
    throw new ErrorHttp(503, 'El reporte Oracle no está disponible. Intenta nuevamente.');
  } finally {
    await conexion?.close();
  }
}

// Una sincronizacion a la vez, para no insertar dos veces la misma venta.
let enCurso;
export function reporteOracle() {
  enCurso ||= generar().finally(() => { enCurso = null; });
  return enCurso;
}
