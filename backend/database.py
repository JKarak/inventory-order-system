import os
from sqlalchemy import create_engine, URL
from sqlalchemy.orm import DeclarativeBase, sessionmaker

engine = create_engine(URL.create('postgresql+psycopg', username='shop',
    password=os.environ['DB_PASSWORD'], host='db', database='shop'), pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)

class Base(DeclarativeBase):
    pass

def get_db():
    with SessionLocal() as db:
        yield db
