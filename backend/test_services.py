from types import SimpleNamespace
import pytest
from fastapi import HTTPException
from services import change_stock

class FakeDB:
    def __init__(self): self.rows=[]
    def add(self,row): self.rows.append(row)

def test_receipt():
    db=FakeDB(); p=SimpleNamespace(id=1,stock=10)
    change_stock(db,p,5,'receipt')
    assert p.stock==15 and db.rows[0].change==5

def test_sale():
    db=FakeDB(); p=SimpleNamespace(id=1,stock=10)
    change_stock(db,p,-7,'sale',1)
    assert p.stock==3

def test_insufficient():
    db=FakeDB(); p=SimpleNamespace(id=1,stock=3)
    with pytest.raises(HTTPException): change_stock(db,p,-5,'sale',1)
    assert p.stock==3 and not db.rows
