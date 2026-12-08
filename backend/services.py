from fastapi import HTTPException
from sqlalchemy import select
from models import Product, Order, OrderItem, Movement

def locked_product(db, id):
    product = db.scalar(select(Product).where(Product.id==id).with_for_update())
    if product is None:
        raise HTTPException(404,'Товар не найден')
    return product

def change_stock(db, product, change, reason, order_id=None):
    if change == 0 or not 0 <= product.stock + change <= 1000000000:
        raise HTTPException(409,'Недопустимое изменение остатка')
    product.stock += change
    db.add(Movement(product_id=product.id,change=change,reason=reason,order_id=order_id))

def create_order(db, data):
    ids = [item.product_id for item in data.items]
    if len(set(ids)) != len(ids):
        raise HTTPException(422,'Товары не должны повторяться')
    products = {id:locked_product(db,id) for id in sorted(ids)}
    order = Order(customer=data.customer,total=sum(products[i.product_id].price*i.quantity for i in data.items))
    db.add(order)
    db.flush()
    for item in data.items:
        p = products[item.product_id]
        change_stock(db,p,-item.quantity,'Продажа',order.id)
        db.add(OrderItem(order_id=order.id,product_id=p.id,quantity=item.quantity,price=p.price))
    db.commit()
    return order

def update_order(db,id,status):
    order = db.scalar(select(Order).where(Order.id==id).with_for_update())
    if not order:
        raise HTTPException(404,'Заказ не найден')
    if order.status != 'NEW':
        raise HTTPException(409,'Заказ уже закрыт')
    if status == 'CANCELLED':
        items = db.scalars(select(OrderItem).where(OrderItem.order_id==id).order_by(OrderItem.product_id)).all()
        for item in items:
            change_stock(db,locked_product(db,item.product_id),item.quantity,'Отмена',id)
    order.status = status
    db.commit()
    return order
