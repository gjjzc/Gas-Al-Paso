-- Carga en Oracle las ventas cobradas que vienen de MongoDB.
CREATE OR REPLACE PACKAGE PkgSync IS
    FUNCTION ExisteVenta(p_id_venta NUMBER) RETURN NUMBER;
    PROCEDURE RegistrarCabecera(p_id_venta NUMBER, p_fecha DATE, p_id_empleado NUMBER,
        p_empleado VARCHAR2, p_subtotal NUMBER, p_descuento NUMBER, p_total NUMBER);
    PROCEDURE RegistrarDetalle(p_id_venta NUMBER, p_id_producto NUMBER, p_nombre VARCHAR2,
        p_descripcion VARCHAR2, p_peso NUMBER, p_precio_lista NUMBER, p_stock NUMBER,
        p_cantidad NUMBER, p_precio NUMBER, p_subtotal NUMBER, p_descuento NUMBER, p_total NUMBER);
END PkgSync;
/
CREATE OR REPLACE PACKAGE BODY PkgSync IS
    c_tienda CONSTANT NUMBER := 1;

    FUNCTION ExisteVenta(p_id_venta NUMBER) RETURN NUMBER IS
        v_total NUMBER;
    BEGIN
        SELECT COUNT(*) INTO v_total FROM Venta WHERE id_venta = p_id_venta;
        RETURN v_total;
    END;

    -- Privado
    PROCEDURE AsegurarEmpleado(p_id NUMBER, p_nombre VARCHAR2) IS
    BEGIN
        INSERT INTO Empleado VALUES (p_id, p_nombre, c_tienda);
    EXCEPTION
        WHEN DUP_VAL_ON_INDEX THEN NULL;
    END;

    -- Privado: deja el stock de modo que TrgDetalleStock termine en el valor de MongoDB
    PROCEDURE AsegurarProducto(p_id NUMBER, p_nombre VARCHAR2, p_descripcion VARCHAR2,
        p_peso NUMBER, p_precio NUMBER, p_stock NUMBER) IS
    BEGIN
        BEGIN
            INSERT INTO Productos VALUES (p_id, p_nombre, p_descripcion, p_peso, p_precio, p_stock);
        EXCEPTION
            WHEN DUP_VAL_ON_INDEX THEN
                UPDATE Productos SET stock = p_stock WHERE id_producto = p_id;
                UPDATE Productos SET valor_unitario = p_precio
                WHERE id_producto = p_id AND valor_unitario <> p_precio;
        END;
    END;

    PROCEDURE RegistrarCabecera(p_id_venta NUMBER, p_fecha DATE, p_id_empleado NUMBER,
        p_empleado VARCHAR2, p_subtotal NUMBER, p_descuento NUMBER, p_total NUMBER) IS
    BEGIN
        AsegurarEmpleado(p_id_empleado, p_empleado);
        INSERT INTO Venta VALUES (p_id_venta, p_fecha, p_id_empleado, c_tienda,
                                  p_subtotal, p_descuento, p_total);
    END;

    PROCEDURE RegistrarDetalle(p_id_venta NUMBER, p_id_producto NUMBER, p_nombre VARCHAR2,
        p_descripcion VARCHAR2, p_peso NUMBER, p_precio_lista NUMBER, p_stock NUMBER,
        p_cantidad NUMBER, p_precio NUMBER, p_subtotal NUMBER, p_descuento NUMBER, p_total NUMBER) IS
    BEGIN
        AsegurarProducto(p_id_producto, p_nombre, p_descripcion, p_peso, p_precio_lista,
                         p_stock + p_cantidad);
        INSERT INTO Detalle_venta VALUES (seq_detalle_venta.NEXTVAL, p_id_venta, p_id_producto,
            p_cantidad, p_precio, p_subtotal, p_descuento, p_total);
    END;
END PkgSync;
/
DECLARE
    v_invalidos NUMBER;
BEGIN
    SELECT COUNT(*) INTO v_invalidos FROM user_objects WHERE status <> 'VALID';
    IF v_invalidos > 0 THEN
        RAISE_APPLICATION_ERROR(-20090, 'Hay objetos PL/SQL invalidos');
    END IF;
END;
/
EXIT
