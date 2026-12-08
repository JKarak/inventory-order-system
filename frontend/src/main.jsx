import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

function App() {
  const [session, S] = useState(null),
    [page, P] = useState("Товары"),
    [error, E] = useState(""),
    [products, B] = useState([]),
    [orders, O] = useState([]),
    [moves, M] = useState([]),
    [users, U] = useState([]),
    [cart, C] = useState({}),
    [edit, D] = useState(null),
    [search, Q] = useState(""),
    [details, H] = useState(null);
  async function api(path, method = "GET", body) {
    const r = await fetch("/api/" + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(session ? { Authorization: "Bearer " + session.token } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (!r.ok) {
      if (r.status === 401) S(null);
      const x = await r.json();
      throw Error(
        typeof x.detail === "string" ? x.detail : "Проверьте введенные данные",
      );
    }
    return r.json();
  }
  async function load() {
    B(await api("products"));
    O(await api("orders"));
    M(await api("movements"));
    if (session.role === "ADMIN") U(await api("users"));
  }
  async function run(fn) {
    E("");
    try {
      await fn();
    } catch (e) {
      E(e.message);
    }
  }
  useEffect(() => {
    if (session) run(load);
  }, [session]);
  function form(fn) {
    return (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      run(() => fn(f, e.target));
    };
  }
  if (!session)
    return (
      <main className="login">
        <h1>Склад и заказы</h1>
        <form
          onSubmit={form(async (f) => {
            S(await api("login", "POST", f));
            P("Товары");
          })}
        >
          <input name="username" placeholder="Логин" required />
          <input
            name="password"
            type="password"
            placeholder="Пароль"
            required
          />
          <button>Войти</button>
        </form>
        {error && <p className="error">{error}</p>}
      </main>
    );
  const mutate = (path, method, body) =>
    run(async () => {
      await api(path, method, body);
      await load();
    });
  return (
    <>
      <header>
        <strong>Склад и заказы</strong>
        <span>{session.role}</span>
        <button
          onClick={() => {
            S(null);
            C({});
            D(null);
            H(null);
            E("");
          }}
        >
          Выйти
        </button>
      </header>
      <nav>
        {[
          "Главная",
          "Товары",
          "Заказы",
          "Движение товаров",
          ...(session.role === "ADMIN" ? ["Сотрудники"] : []),
        ].map((p) => (
          <button
            key={p}
            className={p === page ? "active" : ""}
            onClick={() => {
              P(p);
              H(null);
            }}
          >
            {p}
          </button>
        ))}
      </nav>
      <main>
        <h1>{page}</h1>
        {error && <p className="error">{error}</p>}
        {page === "Главная" && (
          <section className="stats">
            {[
              ["Товаров", products.length],
              [
                "Низкий остаток",
                products.filter((p) => p.stock <= p.minimum).length,
              ],
              ["Заказов", orders.length],
              [
                "Завершено",
                orders.filter((o) => o.status === "COMPLETED").length,
              ],
            ].map(([k, v]) => (
              <article key={k}>
                {k}
                <h2>{v}</h2>
              </article>
            ))}
          </section>
        )}

        {page === "Товары" && (
          <>
            <section className="product-panel">
              <h2>{edit ? "Редактирование товара" : "Добавление товара"}</h2>

              <form
                className="product-form"
                key={edit?.id || "new"}
                onSubmit={form(async (f, el) => {
                  await api(
                    edit ? "products/" + edit.id : "products",
                    edit ? "PUT" : "POST",
                    {
                      ...f,
                      minimum: Number(f.minimum),
                    },
                  );

                  D(null);
                  el.reset();
                  await load();
                })}
              >
                <label>
                  Артикул
                  <input
                    name="sku"
                    placeholder="Например, KB-001"
                    defaultValue={edit?.sku}
                    required
                  />
                </label>

                <label>
                  Название
                  <input
                    name="name"
                    placeholder="Название товара"
                    defaultValue={edit?.name}
                    required
                  />
                </label>

                <label>
                  Категория
                  <input
                    name="category"
                    placeholder="Например, Электроника"
                    defaultValue={edit?.category}
                    required
                  />
                </label>

                <label>
                  Цена, ₽
                  <input
                    name="price"
                    type="number"
                    min="0.01"
                    step="0.01"
                    placeholder="0.00"
                    defaultValue={edit?.price}
                    required
                  />
                </label>

                <label>
                  Минимальный остаток, шт.
                  <input
                    name="minimum"
                    type="number"
                    min="0"
                    max="1000000"
                    step="1"
                    defaultValue={edit?.minimum ?? 5}
                    required
                  />
                </label>

                <div className="form-actions">
                  <button>
                    {edit ? "Сохранить изменения" : "Добавить товар"}
                  </button>

                  {edit && (
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => D(null)}
                    >
                      Отмена
                    </button>
                  )}
                </div>
              </form>
            </section>

            <div className="search-panel">
              <label>
                Поиск товаров
                <input
                  className="product-search"
                  placeholder="Поиск по названию или артикулу"
                  value={search}
                  onChange={(e) => Q(e.target.value)}
                />
              </label>
            </div>

            <div className="table-wrapper">
              <table className="product-table">
                <thead>
                  <tr>
                    <th>Артикул</th>
                    <th>Название</th>
                    <th>Категория</th>
                    <th>Цена, ₽</th>
                    <th>Остаток, шт.</th>
                    <th>Мин. остаток, шт.</th>
                    <th>Действия</th>
                  </tr>
                </thead>

                <tbody>
                  {products
                    .filter((p) =>
                      (p.name + " " + p.sku)
                        .toLowerCase()
                        .includes(search.toLowerCase()),
                    )
                    .map((p) => (
                      <tr key={p.id}>
                        <td>{p.sku}</td>
                        <td>{p.name}</td>
                        <td>{p.category}</td>

                        <td>
                          {Number(p.price).toLocaleString("ru-RU", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </td>

                        <td>
                          <span
                            className={
                              p.stock <= p.minimum
                                ? "stock-badge stock-low"
                                : "stock-badge stock-normal"
                            }
                          >
                            {p.stock}
                          </span>
                        </td>

                        <td>{p.minimum}</td>

                        <td>
                          <button
                            type="button"
                            className="secondary-button"
                            onClick={() => {
                              D(p);
                              window.scrollTo({
                                top: 0,
                                behavior: "smooth",
                              });
                            }}
                          >
                            Редактировать
                          </button>

                          <form
                            className="stock-form"
                            onSubmit={(e) => {
                              e.preventDefault();

                              const el = e.currentTarget;
                              const quantity = Number(
                                new FormData(el).get("quantity"),
                              );

                              const operation = e.nativeEvent.submitter?.value;

                              if (!operation) return;

                              const change =
                                operation === "outbound" ? -quantity : quantity;

                              run(async () => {
                                await api(
                                  "products/" + p.id + "/stock",
                                  "POST",
                                  { change },
                                );

                                el.reset();
                                await load();
                              });
                            }}
                          >
                            <label>
                              Количество, шт.
                              <input
                                name="quantity"
                                type="number"
                                min="1"
                                max="1000000"
                                step="1"
                                placeholder="0"
                                required
                              />
                            </label>

                            <div className="stock-actions">
                              <button
                                type="submit"
                                value="inbound"
                                className="inbound-button"
                              >
                                + Поступление
                              </button>

                              <button
                                type="submit"
                                value="outbound"
                                className="outbound-button"
                              >
                                − Списание
                              </button>
                            </div>
                          </form>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>

            {products.filter((p) =>
              (p.name + " " + p.sku)
                .toLowerCase()
                .includes(search.toLowerCase()),
            ).length === 0 && (
              <p className="empty-message">Товары не найдены.</p>
            )}
          </>
        )}

        {page === "Заказы" && (
          <>
            <h2>Новый заказ</h2>

            <form
              onSubmit={form(async (f, el) => {
                await api("orders", "POST", {
                  customer: f.customer,
                  items: Object.entries(cart)
                    .filter(([, q]) => Number(q) > 0)
                    .map(([id, q]) => ({
                      product_id: Number(id),
                      quantity: Number(q),
                    })),
                });

                C({});
                el.reset();
                await load();
              })}
            >
              <input
                name="customer"
                placeholder="Покупатель / контакт"
                required
              />

              <div className="items">
                {products.map((p) => (
                  <label key={p.id}>
                    {p.name} - {p.price} ₽ (остаток {p.stock})
                    <input
                      type="number"
                      min="0"
                      max={p.stock}
                      step="1"
                      placeholder="0"
                      value={cart[p.id] ?? ""}
                      onChange={(e) => {
                        const value = e.target.value;

                        C((prev) => ({
                          ...prev,
                          [p.id]: value === "" ? "" : Number(value),
                        }));
                      }}
                    />
                  </label>
                ))}
              </div>

              <button>Создать заказ</button>
            </form>

            <table>
              <thead>
                <tr>
                  <th>№</th>
                  <th>Покупатель</th>
                  <th>Сумма, ₽</th>
                  <th>Статус</th>
                  <th>Действия</th>
                </tr>
              </thead>

              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td>{o.id}</td>
                    <td>{o.customer}</td>
                    <td>{o.total}</td>

                    <td>
                      {
                        {
                          NEW: "Новый",
                          COMPLETED: "Завершен",
                          CANCELLED: "Отменен",
                        }[o.status]
                      }
                    </td>

                    <td>
                      <button
                        onClick={() =>
                          run(async () => H(await api("orders/" + o.id)))
                        }
                      >
                        Состав
                      </button>

                      {o.status === "NEW" && (
                        <>
                          <button
                            onClick={() =>
                              mutate("orders/" + o.id, "PATCH", {
                                status: "COMPLETED",
                              })
                            }
                          >
                            Завершить
                          </button>

                          <button
                            onClick={() =>
                              mutate("orders/" + o.id, "PATCH", {
                                status: "CANCELLED",
                              })
                            }
                          >
                            Отменить
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {details && (
              <article>
                <h2>Состав заказа №{details.order.id}</h2>

                {details.items.map((i) => (
                  <p key={i.id}>
                    {products.find((p) => p.id === i.product_id)?.name} -{" "}
                    {i.quantity} шт. × {i.price} ₽
                  </p>
                ))}
              </article>
            )}
          </>
        )}

        {page === "Движение товаров" && (
          <table>
            <thead>
              <tr>
                <th>Товар</th>
                <th>Изменение</th>
                <th>Причина</th>
                <th>Дата</th>
              </tr>
            </thead>
            <tbody>
              {moves.map((m) => (
                <tr key={m.id}>
                  <td>{products.find((p) => p.id === m.product_id)?.name}</td>
                  <td>{m.change}</td>
                  <td>{m.reason}</td>
                  <td>{new Date(m.created_at).toLocaleString("ru-RU")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {page === "Сотрудники" && (
          <>
            <form
              onSubmit={form(async (f, el) => {
                await api("users", "POST", f);
                el.reset();
                await load();
              })}
            >
              <input name="username" placeholder="Логин" required />
              <input
                name="password"
                type="password"
                minLength="15"
                placeholder="Пароль (от 15 символов)"
                required
              />
              <button>Создать менеджера</button>
            </form>
            <table>
              <thead>
                <tr>
                  <th>Логин</th>
                  <th>Роль</th>
                  <th>Активен</th>
                  <th>Действие</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>{u.username}</td>
                    <td>{u.role}</td>
                    <td>{u.active ? "Да" : "Нет"}</td>
                    <td>
                      {u.role === "MANAGER" && (
                        <button
                          onClick={() =>
                            mutate("users/" + u.id + "/toggle", "POST")
                          }
                        >
                          {u.active ? "Блокировать" : "Разблокировать"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </main>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
