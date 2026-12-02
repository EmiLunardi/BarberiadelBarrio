<?php
namespace Infrastructure\Persistence;
use PDO;

class TiendaRepository {
    private $db;

    public function __construct(Database $database) {
        $this->db = $database->getConnection();
        $columnas = [
            "ALTER TABLE pedidos ADD COLUMN entregado TINYINT(1) NOT NULL DEFAULT 0",
            "ALTER TABLE pedidos ADD COLUMN metodo_pago VARCHAR(50) NOT NULL DEFAULT 'local'",
            "ALTER TABLE pedidos ADD COLUMN estado_pago VARCHAR(30) NOT NULL DEFAULT 'pendiente_local'",
            "ALTER TABLE pedidos ADD COLUMN mp_payment_id VARCHAR(100) NULL DEFAULT NULL",
            "ALTER TABLE pedidos ADD COLUMN mp_preference_id VARCHAR(120) NULL DEFAULT NULL",
            "ALTER TABLE pedidos ADD COLUMN stock_descontado TINYINT(1) NOT NULL DEFAULT 1"
        ];
        foreach ($columnas as $sql) {
            try {
                $this->db->exec($sql);
            } catch (\Throwable $e) {
                // La columna ya existe
            }
        }
    }

    public function getProductos() {
        $stmt = $this->db->query("SELECT * FROM productos WHERE activo = 1");
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    public function addProducto($nombre, $categoria, $precio, $stock, $imagen_url) {
        $stmt = $this->db->prepare("INSERT INTO productos (nombre, categoria, precio, stock, imagen_url) VALUES (?, ?, ?, ?, ?)");
        return $stmt->execute([$nombre, $categoria, $precio, $stock, $imagen_url]);
    }

    public function updateProducto($id, $nombre, $categoria, $precio, $stock) {
        $stmt = $this->db->prepare("UPDATE productos SET nombre=?, categoria=?, precio=?, stock=? WHERE id_producto=?");
        return $stmt->execute([$nombre, $categoria, $precio, $stock, $id]);
    }

    public function deleteProducto($id) {
        // Soft delete
        $stmt = $this->db->prepare("UPDATE productos SET activo = 0 WHERE id_producto=?");
        return $stmt->execute([$id]);
    }

    public function createPedido($id_usuario, $items, string $metodoPago = 'local', bool $descontarStockAhora = true) {
        if (empty($items) || !is_array($items)) {
            throw new \Exception("El carrito está vacío.");
        }

        try {
            $this->db->beginTransaction();

            $total = 0;
            $itemsDetalle = [];

            // Verificar stock y calcular total
            foreach ($items as $item) {
                $idProd = (int) ($item['id_producto'] ?? 0);
                $cantidad = (int) ($item['cantidad'] ?? 0);
                if ($idProd <= 0 || $cantidad <= 0) {
                    throw new \Exception("Cantidad inválida en el carrito.");
                }

                $stmt = $this->db->prepare("SELECT nombre, precio, stock FROM productos WHERE id_producto = ? AND activo = 1 FOR UPDATE");
                $stmt->execute([$idProd]);
                $prod = $stmt->fetch(PDO::FETCH_ASSOC);

                if (!$prod || $prod['stock'] < $cantidad) {
                    throw new \Exception("Stock insuficiente para el producto ID: " . $idProd);
                }

                $precio = (float) $prod['precio'];
                $total += $precio * $cantidad;
                $itemsDetalle[] = [
                    'id_producto' => $idProd,
                    'nombre' => $prod['nombre'],
                    'precio' => $precio,
                    'cantidad' => $cantidad
                ];
            }

            $estadoPago = $metodoPago === 'local' ? 'pendiente_local' : 'pendiente';
            $stockDescontado = $descontarStockAhora ? 1 : 0;

            // Insertar pedido
            $stmt = $this->db->prepare("
                INSERT INTO pedidos (id_usuario, total, metodo_pago, estado_pago, stock_descontado)
                VALUES (?, ?, ?, ?, ?)
            ");
            $stmt->execute([$id_usuario, $total, $metodoPago, $estadoPago, $stockDescontado]);
            $id_pedido = (int) $this->db->lastInsertId();

            // Insertar detalles y descontar stock si corresponde
            $stmtDetalle = $this->db->prepare("INSERT INTO pedido_detalle (id_pedido, id_producto, cantidad, precio_unitario) VALUES (?, ?, ?, ?)");
            $stmtStock = $this->db->prepare("UPDATE productos SET stock = stock - ? WHERE id_producto = ?");

            foreach ($itemsDetalle as $item) {
                $stmtDetalle->execute([$id_pedido, $item['id_producto'], $item['cantidad'], $item['precio']]);
                if ($descontarStockAhora) {
                    $stmtStock->execute([$item['cantidad'], $item['id_producto']]);
                }
            }

            $this->db->commit();
            return [
                'id_pedido' => $id_pedido,
                'total' => $total,
                'metodo_pago' => $metodoPago,
                'estado_pago' => $estadoPago,
                'items_detalle' => $itemsDetalle
            ];

        } catch (\Exception $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    public function guardarPreferenciaPedido(int $idPedido, string $preferenceId): void {
        $stmt = $this->db->prepare("UPDATE pedidos SET mp_preference_id = ? WHERE id_pedido = ?");
        $stmt->execute([$preferenceId, $idPedido]);
    }

    public function obtenerPedidoPorId(int $idPedido): ?array {
        $stmt = $this->db->prepare("
            SELECT p.id_pedido, p.id_usuario, p.fecha, p.total, p.entregado,
                   p.metodo_pago, p.estado_pago, p.mp_payment_id, p.mp_preference_id, p.stock_descontado,
                   u.nombre AS cliente, u.email AS cliente_email
            FROM pedidos p
            JOIN usuarios u ON p.id_usuario = u.id_usuario
            WHERE p.id_pedido = ?
        ");
        $stmt->execute([$idPedido]);
        $pedido = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$pedido) {
            return null;
        }

        $stmt2 = $this->db->prepare("
            SELECT pd.id_producto, pd.cantidad, pd.precio_unitario, pr.nombre
            FROM pedido_detalle pd
            JOIN productos pr ON pd.id_producto = pr.id_producto
            WHERE pd.id_pedido = ?
        ");
        $stmt2->execute([$idPedido]);
        $pedido['detalles'] = $stmt2->fetchAll(PDO::FETCH_ASSOC);

        return $pedido;
    }

    public function actualizarEstadoPago(int $idPedido, string $estadoPago, ?string $mpPaymentId = null, ?string $metodoPago = null): ?array {
        try {
            $this->db->beginTransaction();

            $stmt = $this->db->prepare("SELECT * FROM pedidos WHERE id_pedido = ? FOR UPDATE");
            $stmt->execute([$idPedido]);
            $pedido = $stmt->fetch(PDO::FETCH_ASSOC);

            if (!$pedido) {
                $this->db->rollBack();
                return null;
            }

            $stockYaDescontado = ((int) ($pedido['stock_descontado'] ?? 1)) === 1;
            $nuevoStockDescontado = $stockYaDescontado ? 1 : 0;

            if ($estadoPago === 'aprobado' && !$stockYaDescontado) {
                $stmtDet = $this->db->prepare("SELECT id_producto, cantidad FROM pedido_detalle WHERE id_pedido = ?");
                $stmtDet->execute([$idPedido]);
                $detalles = $stmtDet->fetchAll(PDO::FETCH_ASSOC);

                $stmtStock = $this->db->prepare("UPDATE productos SET stock = GREATEST(0, stock - ?) WHERE id_producto = ?");
                foreach ($detalles as $det) {
                    $stmtStock->execute([(int) $det['cantidad'], (int) $det['id_producto']]);
                }
                $nuevoStockDescontado = 1;
            }

            $metodoFinal = $metodoPago ?: $pedido['metodo_pago'];
            $paymentIdFinal = $mpPaymentId ?: $pedido['mp_payment_id'];

            $stmtUpd = $this->db->prepare("
                UPDATE pedidos
                SET estado_pago = ?, mp_payment_id = ?, metodo_pago = ?, stock_descontado = ?
                WHERE id_pedido = ?
            ");
            $stmtUpd->execute([$estadoPago, $paymentIdFinal, $metodoFinal, $nuevoStockDescontado, $idPedido]);

            $this->db->commit();
            return $this->obtenerPedidoPorId($idPedido);
        } catch (\Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $e;
        }
    }

    public function getPedidos() {
        $stmt = $this->db->query("
            SELECT p.id_pedido, p.fecha, p.total, p.metodo_pago, p.estado_pago, p.mp_payment_id, u.nombre as cliente 
            FROM pedidos p 
            JOIN usuarios u ON p.id_usuario = u.id_usuario 
            WHERE p.entregado = 0
            ORDER BY p.fecha DESC
        ");
        $pedidos = $stmt->fetchAll(PDO::FETCH_ASSOC);

        foreach ($pedidos as &$pedido) {
            $stmt2 = $this->db->prepare("
                SELECT pd.cantidad, pd.precio_unitario, pr.nombre 
                FROM pedido_detalle pd 
                JOIN productos pr ON pd.id_producto = pr.id_producto 
                WHERE pd.id_pedido = ?
            ");
            $stmt2->execute([$pedido['id_pedido']]);
            $pedido['detalles'] = $stmt2->fetchAll(PDO::FETCH_ASSOC);
        }

        return $pedidos;
    }

    public function getMisPedidos(int $idUsuario): array {
        $stmt = $this->db->prepare("
            SELECT p.id_pedido, p.fecha, p.total, p.entregado, p.metodo_pago, p.estado_pago, p.mp_payment_id,
                   u.nombre AS cliente
            FROM pedidos p
            JOIN usuarios u ON p.id_usuario = u.id_usuario
            WHERE p.id_usuario = ?
            ORDER BY p.entregado ASC, p.fecha DESC, p.id_pedido DESC
        ");
        $stmt->execute([$idUsuario]);
        $pedidos = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $stmtDet = $this->db->prepare("
            SELECT pd.id_producto, pd.cantidad, pd.precio_unitario, pr.nombre, pr.categoria, pr.imagen_url
            FROM pedido_detalle pd
            JOIN productos pr ON pd.id_producto = pr.id_producto
            WHERE pd.id_pedido = ?
        ");

        foreach ($pedidos as &$pedido) {
            $stmtDet->execute([$pedido['id_pedido']]);
            $pedido['detalles'] = $stmtDet->fetchAll(PDO::FETCH_ASSOC);
        }

        return $pedidos;
    }

    public function entregarPedido($id_pedido) {
        $stmt = $this->db->prepare("UPDATE pedidos SET entregado = 1 WHERE id_pedido = ?");
        return $stmt->execute([$id_pedido]);
    }
}
