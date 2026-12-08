import os
from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from database import Base, engine, SessionLocal, get_db
from models import User, Product, Order, OrderItem, Movement
from schemas import Login, Employee, ProductInput, StockInput, OrderInput, StatusInput
from security import hasher, token, current_user, admin
from services import locked_product, change_stock, create_order, update_order

@asynccontextmanager
async def lifespan(app):
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        if not db.scalar(select(User).where(User.username=='admin')):
            password = os.environ['ADMIN_PASSWORD']
            if len(password)<15:
                raise RuntimeError('ADMIN_PASSWORD must have at least 15 characters')
            db.add(User(username='admin',password_hash=hasher.hash(password),role='ADMIN'))
            db.commit()
    yield

app = FastAPI(title='Inventory MVP', lifespan=lifespan)

def save(db):
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409,'Нарушение уникальности или ограничения данных')

@app.post('/api/login')
def login(data:Login, db=Depends(get_db)):
    user=db.scalar(select(User).where(User.username==data.username))
    if not user or not user.active or not hasher.verify(data.password,user.password_hash):
        raise HTTPException(401,'Неверный логин или пароль')
    return {'token':token(user),'role':user.role}

@app.get('/api/users')
def users(db=Depends(get_db), user=Depends(admin)):
    return [{'id':u.id,'username':u.username,'role':u.role,'active':u.active} for u in db.scalars(select(User).order_by(User.id))]

@app.post('/api/users',status_code=201)
def add_user(data:Employee,db=Depends(get_db),user=Depends(admin)):
    db.add(User(username=data.username,password_hash=hasher.hash(data.password),role='MANAGER'))
    save(db)
    return {'ok':True}

@app.post('/api/users/{id}/toggle')
def toggle(id:int,db=Depends(get_db),user=Depends(admin)):
    target=db.get(User,id)
    if not target or target.role=='ADMIN':
        raise HTTPException(409,'Можно блокировать только менеджеров')
    target.active=not target.active
    db.commit()
    return {'ok':True}

@app.get('/api/products')
def products(db=Depends(get_db),user=Depends(current_user)):
    return db.scalars(select(Product).order_by(Product.id)).all()

@app.post('/api/products',status_code=201)
def add_product(data:ProductInput,db=Depends(get_db),user=Depends(current_user)):
    p=Product(**data.model_dump(),stock=0)
    db.add(p)
    save(db)
    return p

@app.put('/api/products/{id}')
def edit_product(id:int,data:ProductInput,db=Depends(get_db),user=Depends(current_user)):
    p=locked_product(db,id)
    for key,value in data.model_dump().items():
        setattr(p,key,value)
    save(db)
    return p

@app.post('/api/products/{id}/stock')
def stock(id:int,data:StockInput,db=Depends(get_db),user=Depends(current_user)):
    p=locked_product(db,id)
    change_stock(db,p,data.change,'Поступление' if data.change>0 else 'Списание')
    db.commit()
    return p

@app.get('/api/movements')
def movements(db=Depends(get_db),user=Depends(current_user)):
    return db.scalars(select(Movement).order_by(Movement.id.desc())).all()

@app.get('/api/orders')
def orders(db=Depends(get_db),user=Depends(current_user)):
    return db.scalars(select(Order).order_by(Order.id.desc())).all()

@app.get('/api/orders/{id}')
def order_details(id:int,db=Depends(get_db),user=Depends(current_user)):
    order=db.get(Order,id)
    if not order:
        raise HTTPException(404,'Заказ не найден')
    return {'order':order,'items':db.scalars(select(OrderItem).where(OrderItem.order_id==id)).all()}

@app.post('/api/orders',status_code=201)
def add_order(data:OrderInput,db=Depends(get_db),user=Depends(current_user)):
    return create_order(db,data)

@app.patch('/api/orders/{id}')
def status(id:int,data:StatusInput,db=Depends(get_db),user=Depends(current_user)):
    return update_order(db,id,data.status)
